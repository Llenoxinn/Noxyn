using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record TaskInput(string? Title, string? Details, string? CourseCode, TaskType? Type, Priority? Priority, DateTime? DueAt,
    DateTime? PlannedStartAt = null, int? EstimateMinutes = null);

public record CompleteInput(bool Completed);

public static class TaskEndpoints
{
    public static void MapTaskEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/tasks");
        group.MapTaskSeriesEndpoints();

        group.MapGet("/", async (NoxynDbContext db, string? courseCode, string? status, string? from, string? to) =>
        {
            var v = new Validator();
            if (status is not (null or "all" or "open" or "done"))
            {
                v.Add("status", "Status must be open, done or all.");
            }

            var fromUtc = ParseDate(v, "from", from);
            var toUtc = ParseDate(v, "to", to);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var query = db.Tasks.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(courseCode))
            {
                query = query.Where(t => t.CourseCode == courseCode);
            }

            query = status switch
            {
                "open" => query.Where(t => t.CompletedAt == null),
                "done" => query.Where(t => t.CompletedAt != null),
                _ => query,
            };

            if (fromUtc is { } f)
            {
                query = query.Where(t => t.DueAt >= f);
            }

            if (toUtc is { } u)
            {
                query = query.Where(t => t.DueAt <= u);
            }

            var tasks = await query
                .OrderBy(t => t.DueAt == null)
                .ThenBy(t => t.DueAt)
                .ThenBy(t => t.Id)
                .ToListAsync();
            return Results.Ok(tasks);
        });

        group.MapPost("/", async (TaskInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var task = new TaskItem { Title = input.Title!.Trim(), CreatedAt = now, UpdatedAt = now };
            Apply(task, input);
            db.Tasks.Add(task);
            await db.SaveChangesAsync();
            return Results.Created($"/api/tasks/{task.Id}", task);
        });

        // scope=later also copies the fields and the Manila time of day to the open occurrences after this one.
        group.MapPut("/{id:int}", async (int id, string? scope, TaskInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var task = await db.Tasks.FindAsync(id);
            if (task is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            var later = ParseScope(v, scope, task);
            if (later && input.DueAt is null)
            {
                v.Add("dueAt", "A repeating task needs a due date to change this and later ones.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var followers = later ? await LaterAsync(db, task) : [];
            Apply(task, input);
            task.UpdatedAt = now;
            if (followers.Count > 0)
            {
                var time = TaskSeriesEndpoints.ManilaTime(task.DueAt!.Value);
                foreach (var next in followers)
                {
                    var due = TaskSeriesEndpoints.ToUtc(TaskSeriesEndpoints.ManilaDate(next.DueAt!.Value), time);
                    var (planned, estimate) = (next.PlannedStartAt, next.EstimateMinutes); // each occurrence keeps its own
                    Apply(next, input);
                    next.PlannedStartAt = planned;
                    next.EstimateMinutes = estimate;
                    next.DueAt = due;
                    next.UpdatedAt = now;
                }
            }

            await db.SaveChangesAsync();
            return Results.Ok(task);
        });

        group.MapPatch("/{id:int}/complete", async (int id, CompleteInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var task = await db.Tasks.FindAsync(id);
            if (task is null)
            {
                return Results.NotFound();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            task.CompletedAt = input.Completed ? now : null;
            task.UpdatedAt = now;
            await db.SaveChangesAsync();
            return Results.Ok(task);
        });

        // scope=later also deletes the open occurrences after this one and returns every deleted id, for Undo.
        group.MapDelete("/{id:int}", async (int id, string? scope, NoxynDbContext db, TimeProvider clock) =>
        {
            var task = await db.Tasks.FindAsync(id);
            if (task is null)
            {
                return Results.NotFound();
            }

            var v = new Validator();
            var later = ParseScope(v, scope, task);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            List<TaskItem> deleted = [task, .. later ? await LaterAsync(db, task) : []];
            deleted.ForEach(t => t.DeletedAt = now);
            await db.SaveChangesAsync();
            return later ? Results.Ok(new { ids = deleted.Select(t => t.Id) }) : Results.NoContent();
        });

        // Restoring a task that is not deleted changes nothing, so pressing Undo twice is safe.
        group.MapPost("/{id:int}/restore", async (int id, NoxynDbContext db) =>
        {
            var task = await db.Tasks.IgnoreQueryFilters().FirstOrDefaultAsync(t => t.Id == id);
            if (task is null)
            {
                return Results.NotFound();
            }

            task.DeletedAt = null;
            await db.SaveChangesAsync();
            return Results.Ok(task);
        });
    }

    /// <summary>Permanently removes tasks deleted more than 30 days ago. Runs at startup.</summary>
    public static Task<int> PurgeDeletedAsync(NoxynDbContext db, DateTime now)
    {
        var cutoff = now.AddDays(-30);
        return db.Tasks.IgnoreQueryFilters().Where(t => t.DeletedAt != null && t.DeletedAt < cutoff).ExecuteDeleteAsync();
    }

    /// <summary>Reads ?scope=one|later (default one). "later" needs a task that belongs to a series and has a due date.</summary>
    private static bool ParseScope(Validator v, string? scope, TaskItem task)
    {
        switch (scope)
        {
            case null or "" or "one":
                return false;
            case "later" when task.SeriesId is null:
                v.Add("scope", "This task does not repeat, so there are no later ones.");
                return false;
            case "later" when task.DueAt is null:
                v.Add("scope", "This task has no due date, so later ones cannot be found. Give it a date first.");
                return false;
            case "later":
                return true;
            default:
                v.Add("scope", "Scope must be one or later.");
                return false;
        }
    }

    /// <summary>The open occurrences of the task's series due after it (none when the task has no due date).</summary>
    private static async Task<List<TaskItem>> LaterAsync(NoxynDbContext db, TaskItem task)
    {
        if (task.DueAt is not { } due)
        {
            return [];
        }

        return await db.Tasks
            .Where(t => t.SeriesId == task.SeriesId && t.Id != task.Id && t.CompletedAt == null && t.DueAt > due)
            .OrderBy(t => t.DueAt)
            .ToListAsync();
    }

    private static async Task<Validator> ValidateAsync(NoxynDbContext db, TaskInput input)
    {
        var v = new Validator();
        v.Title(input.Title);
        v.MaxLength("details", "Details", input.Details, 5_000);
        await v.CourseCodeAsync(db, input.CourseCode, required: false);
        if (input.Type is null)
        {
            v.Add("type", "Type is required.");
        }

        if (input.Priority is null)
        {
            v.Add("priority", "Priority is required.");
        }

        if (input.DueAt is { Kind: DateTimeKind.Unspecified })
        {
            v.Add("dueAt", "Due date must include a UTC offset, e.g. 2026-03-10T23:59:00+08:00.");
        }

        if (input.PlannedStartAt is { Kind: DateTimeKind.Unspecified })
        {
            v.Add("plannedStartAt", "Planned start must include a UTC offset, e.g. 2026-03-10T19:00:00+08:00.");
        }

        Estimate(v, "estimateMinutes", "Estimate", input.EstimateMinutes);

        return v;
    }

    /// <summary>Adds an error unless the estimate is null or 5 to 600 minutes in steps of 5.</summary>
    public static void Estimate(Validator v, string field, string label, int? minutes)
    {
        if (minutes is { } m && (m is < 5 or > 600 || m % 5 != 0))
        {
            v.Add(field, $"{label} must be 5 to 600 minutes, in steps of 5.");
        }
    }

    private static void Apply(TaskItem task, TaskInput input)
    {
        task.Title = input.Title!.Trim();
        task.Details = input.Details;
        task.CourseCode = string.IsNullOrWhiteSpace(input.CourseCode) ? null : input.CourseCode;
        task.Type = input.Type!.Value;
        task.Priority = input.Priority!.Value;
        task.DueAt = input.DueAt is { } due ? Utc.Normalize(due) : null;
        task.PlannedStartAt = input.PlannedStartAt is { } start ? Utc.Normalize(start) : null;
        task.EstimateMinutes = input.EstimateMinutes;
    }

    private static DateTime? ParseDate(Validator v, string field, string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        if (DateTimeOffset.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var parsed))
        {
            return parsed.UtcDateTime;
        }

        v.Add(field, "Must be an ISO 8601 date.");
        return null;
    }
}
