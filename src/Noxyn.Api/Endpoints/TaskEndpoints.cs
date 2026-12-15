using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record TaskInput(string? Title, string? Details, string? CourseCode, TaskType? Type, Priority? Priority, DateTime? DueAt);

public record CompleteInput(bool Completed);

public static class TaskEndpoints
{
    public static void MapTaskEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/tasks");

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

        group.MapPut("/{id:int}", async (int id, TaskInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var task = await db.Tasks.FindAsync(id);
            if (task is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            Apply(task, input);
            task.UpdatedAt = clock.GetUtcNow().UtcDateTime;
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

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db, TimeProvider clock) =>
        {
            var task = await db.Tasks.FindAsync(id);
            if (task is null)
            {
                return Results.NotFound();
            }

            task.DeletedAt = clock.GetUtcNow().UtcDateTime;
            await db.SaveChangesAsync();
            return Results.NoContent();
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

        return v;
    }

    private static void Apply(TaskItem task, TaskInput input)
    {
        task.Title = input.Title!.Trim();
        task.Details = input.Details;
        task.CourseCode = string.IsNullOrWhiteSpace(input.CourseCode) ? null : input.CourseCode;
        task.Type = input.Type!.Value;
        task.Priority = input.Priority!.Value;
        task.DueAt = input.DueAt is { } due ? Utc.Normalize(due) : null;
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
