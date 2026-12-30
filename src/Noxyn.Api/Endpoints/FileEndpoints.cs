using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Files;

namespace Noxyn.Api.Endpoints;

/// <summary>A file as the app sees it: without the name it has on disk.</summary>
public sealed record FileView(int Id, string CourseCode, string Name, string Kind, int? Week, bool IsSyllabus, int? PageCount, int CurrentPage, long Size, DateTime AddedAt, bool Missing);

public sealed record FilePatch(int CurrentPage);

public sealed record HighlightInput(int Page, string? Text, List<double>? Position);

public static class FileEndpoints
{
    public const int MaxName = 200;
    public const int MaxWeek = 52;
    public const int MaxHighlight = 2000;
    public const int MaxBoxes = 100;

    public static void MapFileEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/files");

        group.MapGet("/", async (NoxynDbContext db, FileStore store) =>
            (await db.Files.AsNoTracking().OrderByDescending(f => f.Week).ThenBy(f => f.Id).ToListAsync()).Select(f => View(f, store)));

        // The body is the file itself. A web page cannot send that type to another origin without being asked first.
        group.MapPost("/", async (string? courseCode, string? name, int? week, bool? syllabus, HttpRequest request, NoxynDbContext db, FileStore store, IPdfReader reader, TimeProvider clock) =>
        {
            var v = new Validator();
            await v.CourseCodeAsync(db, courseCode, required: true);
            if (week is < 1 or > MaxWeek)
            {
                v.Add("week", $"The week is between 1 and {MaxWeek}.");
            }

            var (title, kind) = Split(name);
            if (title is null)
            {
                v.Add("file", "Noxyn keeps PDF, PowerPoint and Word files: .pdf, .pptx, .ppt, .docx or .doc.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var file = new StoredFile { CourseCode = courseCode!, Name = title!, Kind = kind!, Week = week, IsSyllabus = syllabus == true, AddedAt = clock.GetUtcNow().UtcDateTime };
            if (await TakeAsync(request, store, reader, file) is { } refused)
            {
                return refused;
            }

            db.Files.Add(file);
            await db.SaveChangesAsync();
            return Results.Created($"/api/files/{file.Id}", View(file, store));
        });

        // "Find it": a new copy for a row whose copy is gone, or a newer version of the same file.
        group.MapPut("/{id:int}/content", async (int id, HttpRequest request, NoxynDbContext db, FileStore store, IPdfReader reader) =>
        {
            if (await db.Files.FindAsync(id) is not { } file)
            {
                return Results.NotFound();
            }

            var old = file.StoredName;
            if (await TakeAsync(request, store, reader, file) is { } refused)
            {
                return refused;
            }

            file.CurrentPage = Math.Min(file.CurrentPage, file.PageCount ?? file.CurrentPage);
            await db.SaveChangesAsync();
            store.Delete(old);
            return Results.Ok(View(file, store));
        });

        group.MapPatch("/{id:int}", async (int id, FilePatch patch, NoxynDbContext db, FileStore store) =>
        {
            if (await db.Files.FindAsync(id) is not { } file)
            {
                return Results.NotFound();
            }

            if (patch.CurrentPage < 1 || patch.CurrentPage > (file.PageCount ?? 1))
            {
                return Invalid("currentPage", "That page is not in this file.");
            }

            file.CurrentPage = patch.CurrentPage;
            await db.SaveChangesAsync();
            return Results.Ok(View(file, store));
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db, FileStore store) =>
        {
            if (await db.Files.FindAsync(id) is not { } file)
            {
                return Results.NotFound();
            }

            var highlights = await db.Highlights.Where(h => h.FileId == id).ToListAsync();
            string trashId;
            try
            {
                trashId = store.Trash(new Trashed(file, highlights));
            }
            catch (FileInUseException ex)
            {
                return Results.Problem(ex.Message, statusCode: StatusCodes.Status409Conflict);
            }

            db.Highlights.RemoveRange(highlights);
            db.Files.Remove(file);
            await db.SaveChangesAsync();
            return Results.Ok(new { trashId });
        });

        group.MapPost("/trash/{trashId}/restore", async (string trashId, NoxynDbContext db, FileStore store) =>
        {
            if (store.Untrash(trashId) is not { } trashed)
            {
                return Results.NotFound();
            }

            // A restore from an export can have brought the row back already: then only what it lacks is added.
            var file = await db.Files.FirstOrDefaultAsync(f => f.StoredName == trashed.File.StoredName);
            await using var transaction = await db.Database.BeginTransactionAsync();
            if (file is null)
            {
                file = trashed.File;
                // Or another file has taken the id.
                if (await db.Files.AnyAsync(f => f.Id == file.Id))
                {
                    file.Id = 0;
                }

                db.Files.Add(file);
                await db.SaveChangesAsync();
            }

            var there = await db.Highlights.AsNoTracking().Where(h => h.FileId == file.Id).ToListAsync();
            foreach (var highlight in trashed.Highlights.Where(h => !there.Any(t => t.Page == h.Page && t.Text == h.Text && t.CreatedAt == h.CreatedAt)))
            {
                highlight.FileId = file.Id;
                if (await db.Highlights.AnyAsync(h => h.Id == highlight.Id))
                {
                    highlight.Id = 0;
                }

                db.Highlights.Add(highlight);
            }

            await db.SaveChangesAsync();
            await transaction.CommitAsync();
            store.Forget(trashId);
            return Results.Ok(View(file, store));
        });

        group.MapGet("/{id:int}/pages/{page:int}", (int id, int page, NoxynDbContext db, FileStore store, PageService pages, IPdfReader reader, CancellationToken ct) =>
            OnPageAsync(id, page, db, store, reader, ct, async file => Results.File(await pages.ImageAsync(file, page, ct), "image/png")));

        group.MapGet("/{id:int}/pages/{page:int}/text", (int id, int page, NoxynDbContext db, FileStore store, PageService pages, IPdfReader reader, CancellationToken ct) =>
            OnPageAsync(id, page, db, store, reader, ct, async file => Results.Ok(await pages.TextAsync(file, page, ct))));

        group.MapGet("/{id:int}/syllabus", async (int id, NoxynDbContext db, FileStore store, PageService pages, CancellationToken ct) =>
        {
            if (await db.Files.AsNoTracking().FirstOrDefaultAsync(f => f.Id == id, ct) is not { } file)
            {
                return Results.NotFound();
            }

            if (file.Kind != "pdf")
            {
                return Results.Ok(new Syllabus([], [], [], [], []));
            }

            if (!store.Exists(file))
            {
                return Gone();
            }

            try
            {
                var semester = await SemesterEndpoints.GetAsync(db);
                return Results.Ok(SyllabusParser.Parse(await pages.LinesAsync(file, ct), semester.StartDate, semester.EndDate));
            }
            catch (PdfException ex)
            {
                return Unreadable(ex);
            }
        });

        // POST only, so no link or image can start a program.
        group.MapPost("/{id:int}/open", async (int id, NoxynDbContext db, FileStore store, IFileOpener opener) =>
        {
            if (await db.Files.AsNoTracking().FirstOrDefaultAsync(f => f.Id == id) is not { } file)
            {
                return Results.NotFound();
            }

            // The path comes from the row, and only a server-made name of an allowed kind gets one.
            if (!FileStore.IsStoredName(file.StoredName, file.Kind) || !store.Exists(file))
            {
                return Gone();
            }

            opener.Open(store.PathOf(file.StoredName)!);
            return Results.NoContent();
        });

        group.MapGet("/{id:int}/highlights", async (int id, NoxynDbContext db) =>
            await db.Highlights.AsNoTracking().Where(h => h.FileId == id).OrderBy(h => h.Page).ThenBy(h => h.Id).ToListAsync());

        group.MapPost("/{id:int}/highlights", async (int id, HighlightInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            if (await db.Files.FindAsync(id) is not { } file)
            {
                return Results.NotFound();
            }

            var text = input.Text?.Trim() ?? "";
            if (input.Page < 1 || input.Page > (file.PageCount ?? 1))
            {
                return Invalid("page", "That page is not in this file.");
            }

            if (text.Length is 0 or > MaxHighlight)
            {
                return Invalid("text", $"Select between 1 and {MaxHighlight:N0} characters.");
            }

            if (!ValidPosition(input.Position))
            {
                return Invalid("position", "That is not a place on the page.");
            }

            var highlight = new FileHighlight { FileId = id, Page = input.Page, Text = text, Position = input.Position!, CreatedAt = clock.GetUtcNow().UtcDateTime };
            db.Highlights.Add(highlight);
            await db.SaveChangesAsync();
            return Results.Created($"/api/files/{id}/highlights/{highlight.Id}", highlight);
        });

        group.MapDelete("/{id:int}/highlights/{highlightId:int}", async (int id, int highlightId, NoxynDbContext db) =>
            await db.Highlights.Where(h => h.Id == highlightId && h.FileId == id).ExecuteDeleteAsync() > 0 ? Results.NoContent() : Results.NotFound());
    }

    public static bool ValidPosition(List<double>? position)
        => position is { Count: > 0 and <= MaxBoxes * 4 } && position.Count % 4 == 0 && position.All(n => n is >= 0 and <= 1);

    private static FileView View(StoredFile f, FileStore store)
        => new(f.Id, f.CourseCode, f.Name, f.Kind, f.Week, f.IsSyllabus, f.PageCount, f.CurrentPage, f.Size, f.AddedAt, !store.Exists(f));

    /// <summary>The shown name and the kind, from the owner's file name. Both null when the kind is not kept.</summary>
    private static (string? Title, string? Kind) Split(string? name)
    {
        var last = (name ?? "").Split('/', '\\')[^1];
        var dot = last.LastIndexOf('.');
        var kind = dot < 0 ? "" : last[(dot + 1)..].ToLowerInvariant();
        if (!FileStore.Kinds.Contains(kind))
        {
            return (null, null);
        }

        var title = new string(last[..dot].Where(c => !char.IsControl(c)).ToArray()).Trim();
        return (title.Length == 0 ? "Untitled" : title[..Math.Min(title.Length, MaxName)], kind);
    }

    /// <summary>Stores the request body as this file's copy and counts its pages; returns why not when it cannot.</summary>
    private static async Task<IResult?> TakeAsync(HttpRequest request, FileStore store, IPdfReader reader, StoredFile file)
    {
        if (request.ContentType != "application/octet-stream")
        {
            return Results.StatusCode(StatusCodes.Status415UnsupportedMediaType);
        }

        var tooLarge = Results.Problem($"This file is larger than {store.MaxBytes / (1024 * 1024)} MB.", statusCode: StatusCodes.Status413PayloadTooLarge);
        if (request.ContentLength > store.MaxBytes)
        {
            return tooLarge;
        }

        // Kestrel's own limit is 30 MB.
        if (request.HttpContext.Features.Get<IHttpMaxRequestBodySizeFeature>() is { IsReadOnly: false } limit)
        {
            limit.MaxRequestBodySize = store.MaxBytes;
        }

        (string Name, long Size)? saved;
        try
        {
            saved = await store.SaveAsync(request.Body, file.Kind, request.HttpContext.RequestAborted);
        }
        catch (TooLargeException)
        {
            return tooLarge;
        }

        if (saved is not { } copy)
        {
            return Invalid("file", $"That is not a .{file.Kind} file inside, whatever its name says.");
        }

        int? pageCount = null;
        if (file.Kind == "pdf")
        {
            try
            {
                pageCount = await reader.PageCountAsync(store.PathOf(copy.Name)!, request.HttpContext.RequestAborted);
            }
            catch (PdfException ex) when (ex.Error is PdfError.Damaged or PdfError.Password)
            {
                store.Delete(copy.Name);
                return Invalid("file", ex.Message);
            }
            catch (PdfException)
            {
                // Kept without a page count: it can still be opened outside, and the pages are counted on first reading.
            }
        }

        (file.StoredName, file.Size, file.PageCount) = (copy.Name, copy.Size, pageCount);
        return null;
    }

    private static async Task<IResult> OnPageAsync(int id, int page, NoxynDbContext db, FileStore store, IPdfReader reader, CancellationToken ct, Func<StoredFile, Task<IResult>> give)
    {
        if (await db.Files.FindAsync([id], ct) is not { Kind: "pdf" } file)
        {
            return Results.NotFound();
        }

        if (!store.Exists(file))
        {
            return Gone();
        }

        try
        {
            if (file.PageCount is null)
            {
                file.PageCount = await reader.PageCountAsync(store.PathOf(file.StoredName)!, ct);
                await db.SaveChangesAsync(ct);
            }

            return page < 1 || page > file.PageCount ? Results.NotFound() : await give(file);
        }
        catch (PdfException ex)
        {
            return Unreadable(ex);
        }
    }

    private static IResult Gone() => Results.Problem("The copy of this file is not in Noxyn's data folder any more.", statusCode: StatusCodes.Status410Gone);

    private static IResult Unreadable(PdfException ex) => Results.Problem(ex.Message, statusCode: StatusCodes.Status422UnprocessableEntity);

    private static IResult Invalid(string field, string message) => Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });
}
