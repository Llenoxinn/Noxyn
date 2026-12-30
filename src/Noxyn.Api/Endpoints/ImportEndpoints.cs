using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Import;

namespace Noxyn.Api.Endpoints;

public sealed record IcsPreviewInput(string? Text);

/// <summary>The chosen items. CourseCode is used only for items that become new tasks.</summary>
public sealed record IcsChoice(string? ExternalId, string? CourseCode);

public sealed record IcsImportInput(string? Text, List<IcsChoice>? Items);

/// <summary>
/// Status: new (will be added), updated (some fields will change), kept (only fields the owner edited differ, so nothing
/// changes), unchanged, or removed (the owner deleted that task, so it is not brought back).
/// </summary>
public sealed record IcsPreviewItem(
    string ExternalId, string Title, string? Details, DateTime DueAt, bool AllDay, bool Repeats,
    string? CourseCode, TaskType Type, string Status, List<ImportChange> Changes);

public sealed record IcsPreview(List<IcsPreviewItem> Items, List<string> Skipped);

public static class ImportEndpoints
{
    private const int MaxText = 2_000_000;

    public static void MapImportEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/import/ics");

        // Reads the file and says what an import would do. Changes no task.
        group.MapPost("/preview", async (IcsPreviewInput input, NoxynDbContext db) =>
        {
            var v = new Validator();
            if (Read(v, input.Text) is not { } file)
            {
                return v.ToResult();
            }

            var known = await KnownAsync(db, file);
            await db.SaveChangesAsync();
            return Results.Ok(new IcsPreview([.. file.Events.Select(e => ToItem(e, known))], file.Skipped));
        });

        group.MapPost("/", async (IcsImportInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = new Validator();
            var file = Read(v, input.Text);
            var choices = new Dictionary<string, string?>(StringComparer.Ordinal);
            foreach (var choice in input.Items ?? [])
            {
                if (string.IsNullOrEmpty(choice?.ExternalId) || !choices.TryAdd(choice.ExternalId, choice.CourseCode))
                {
                    v.Add("items", "Each chosen item needs its own id.");
                }
            }

            if (choices.Count == 0)
            {
                v.Add("items", "Choose at least one item to import.");
            }

            foreach (var code in choices.Values.Distinct())
            {
                await v.CourseCodeAsync(db, code, required: false);
            }

            if (file is null || !v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var known = await KnownAsync(db, file);
            int created = 0, updated = 0;
            await using var tx = await db.Database.BeginTransactionAsync();
            foreach (var e in file.Events.Where(e => choices.ContainsKey(e.Id)))
            {
                if (!known.TryGetValue(e.Id, out var row))
                {
                    var course = choices[e.Id];
                    var task = new TaskItem
                    {
                        Title = e.Title,
                        Details = e.Details,
                        CourseCode = string.IsNullOrWhiteSpace(course) ? null : course,
                        Type = ImportRules.GuessType(e.Title),
                        Priority = Priority.Normal,
                        DueAt = e.DueAt,
                        CreatedAt = now,
                        UpdatedAt = now,
                    };
                    db.Tasks.Add(task);
                    await db.SaveChangesAsync(); // gives the task its id
                    db.TaskImports.Add(new TaskImport { Source = TaskImport.Ics, ExternalId = e.Id, TaskId = task.Id, Title = e.Title, Details = e.Details, DueAt = e.DueAt });
                    created++;
                }
                else if (row.Task is { DeletedAt: null } task)
                {
                    var changes = ImportRules.Changes(task, row.Import, e);
                    if (changes.Any(c => !c.Kept))
                    {
                        ImportRules.Apply(task, row.Import, e, changes);
                        task.UpdatedAt = now;
                        updated++;
                    }
                }
            }

            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return Results.Ok(new { created, updated });
        });
    }

    private static IcsFile? Read(Validator v, string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            v.Add("text", "The file is empty.");
            return null;
        }

        if (text.Length > MaxText)
        {
            v.Add("text", "The file is too large (2 MB at most).");
            return null;
        }

        var file = IcsReader.Parse(text);
        if (file is null)
        {
            v.Add("text", "This is not a calendar (.ics) file.");
        }

        return file;
    }

    /// <summary>
    /// Every imported item with its task, deleted ones included. Also remembers the values the file and a task agree on, for
    /// the preview too, because an item that already matches cannot be chosen for an import. The caller saves.
    /// </summary>
    private static async Task<Dictionary<string, (TaskImport Import, TaskItem? Task)>> KnownAsync(NoxynDbContext db, IcsFile file)
    {
        var imports = await db.TaskImports.Where(i => i.Source == TaskImport.Ics).ToListAsync();
        var ids = imports.Select(i => i.TaskId).ToList();
        var tasks = await db.Tasks.IgnoreQueryFilters().Where(t => ids.Contains(t.Id)).ToDictionaryAsync(t => t.Id);
        var known = imports.ToDictionary(i => i.ExternalId, i => (Import: i, Task: i.TaskId is { } id ? tasks.GetValueOrDefault(id) : null), StringComparer.Ordinal);
        foreach (var e in file.Events)
        {
            if (known.TryGetValue(e.Id, out var row) && row.Task is { DeletedAt: null } task)
            {
                ImportRules.Remember(task, row.Import, e);
            }
        }

        return known;
    }

    private static IcsPreviewItem ToItem(IcsEvent e, Dictionary<string, (TaskImport Import, TaskItem? Task)> known)
    {
        var (status, course, type, changes) = ("new", ImportRules.GuessCourse(e.Categories, e.Title), ImportRules.GuessType(e.Title), new List<ImportChange>());
        if (known.TryGetValue(e.Id, out var row))
        {
            if (row.Task is { DeletedAt: null } task)
            {
                changes = ImportRules.Changes(task, row.Import, e);
                (course, type) = (task.CourseCode, task.Type);
                status = changes.Count == 0 ? "unchanged" : changes.Any(c => !c.Kept) ? "updated" : "kept";
            }
            else
            {
                status = "removed";
            }
        }

        return new IcsPreviewItem(e.Id, e.Title, e.Details, e.DueAt, e.AllDay, e.Repeats, course, type, status, changes);
    }
}
