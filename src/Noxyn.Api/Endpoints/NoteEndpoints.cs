using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record NoteInput(string? CourseCode, string? Title, string? Body, List<string>? Tags);

public record NoteSummary(int Id, string CourseCode, string Title, List<string> Tags, DateTime UpdatedAt, string Excerpt);

public static partial class NoteEndpoints
{
    private const int ExcerptLength = 160;

    [GeneratedRegex(@"\[([^\]]*)\]\([^)]*\)")]
    private static partial Regex Link();

    [GeneratedRegex(@"[#*_`~>\[\]|]")]
    private static partial Regex MarkdownSymbols();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    /// <summary>First 160 characters of the body as plain text (simple Markdown symbol stripping).</summary>
    public static string MakeExcerpt(string body)
    {
        var text = Link().Replace(body, "$1");
        text = MarkdownSymbols().Replace(text, "");
        text = Whitespace().Replace(text, " ").Trim();
        return text.Length <= ExcerptLength ? text : text[..ExcerptLength].TrimEnd();
    }

    public static void MapNoteEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/notes");

        group.MapGet("/", async (NoxynDbContext db, string? courseCode, string? q) =>
        {
            var query = db.Notes.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(courseCode))
            {
                query = query.Where(n => n.CourseCode == courseCode);
            }

            if (!string.IsNullOrWhiteSpace(q))
            {
                var needle = q.Trim().ToLower();
                query = query.Where(n => n.Title.ToLower().Contains(needle) || n.Body.ToLower().Contains(needle));
            }

            var notes = await query.OrderByDescending(n => n.UpdatedAt).ThenByDescending(n => n.Id).ToListAsync();
            return notes.Select(n => new NoteSummary(n.Id, n.CourseCode, n.Title, n.Tags, n.UpdatedAt, MakeExcerpt(n.Body)));
        });

        group.MapGet("/{id:int}", async (int id, NoxynDbContext db) =>
            await db.Notes.AsNoTracking().FirstOrDefaultAsync(n => n.Id == id) is { } note
                ? Results.Ok(note)
                : Results.NotFound());

        group.MapGet("/{id:int}/backlinks", async (int id, NoxynDbContext db) =>
        {
            var title = await db.Notes.AsNoTracking().Where(n => n.Id == id).Select(n => n.Title).FirstOrDefaultAsync();
            if (title is null)
            {
                return Results.NotFound();
            }

            var marker = $"[[{title.Trim()}]]";
            var candidates = await db.Notes.AsNoTracking().Where(n => n.Id != id && n.Body.Contains("[[")).ToListAsync();
            var linking = candidates
                .Where(n => n.Body.Contains(marker, StringComparison.OrdinalIgnoreCase))
                .OrderByDescending(n => n.UpdatedAt).ThenByDescending(n => n.Id)
                .Select(n => new NoteSummary(n.Id, n.CourseCode, n.Title, n.Tags, n.UpdatedAt, MakeExcerpt(n.Body)));
            return Results.Ok(linking);
        });

        group.MapPost("/", async (NoteInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var note = new Note { CourseCode = input.CourseCode!, Title = input.Title!.Trim(), CreatedAt = now, UpdatedAt = now };
            Apply(note, input);
            db.Notes.Add(note);
            await db.SaveChangesAsync();
            return Results.Created($"/api/notes/{note.Id}", note);
        });

        group.MapPut("/{id:int}", async (int id, NoteInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var note = await db.Notes.FindAsync(id);
            if (note is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            Apply(note, input);
            note.UpdatedAt = clock.GetUtcNow().UtcDateTime;
            await db.SaveChangesAsync();
            return Results.Ok(note);
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db) =>
        {
            var note = await db.Notes.FindAsync(id);
            if (note is null)
            {
                return Results.NotFound();
            }

            db.Notes.Remove(note);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static async Task<Validator> ValidateAsync(NoxynDbContext db, NoteInput input)
    {
        var v = new Validator();
        v.Title(input.Title);
        await v.CourseCodeAsync(db, input.CourseCode, required: true);
        return v;
    }

    private static void Apply(Note note, NoteInput input)
    {
        note.CourseCode = input.CourseCode!;
        note.Title = input.Title!.Trim();
        note.Body = input.Body ?? "";
        note.Tags = input.Tags ?? [];
    }
}
