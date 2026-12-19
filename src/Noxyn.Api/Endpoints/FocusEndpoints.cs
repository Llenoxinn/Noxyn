using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record FocusInput(string? CourseCode, int? TaskId, DateTime? StartedAt, DateTime? EndedAt, int? PlannedMinutes, bool? Completed);

public static class FocusEndpoints
{
    public static void MapFocusEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/focus");

        group.MapPost("/", async (FocusInput input, NoxynDbContext db) =>
        {
            var v = new Validator();
            await v.CourseCodeAsync(db, input.CourseCode, required: false);

            if (input.StartedAt is null)
            {
                v.Add("startedAt", "Start time is required.");
            }

            if (input.EndedAt is null)
            {
                v.Add("endedAt", "End time is required.");
            }

            // Without an offset the time is ambiguous, and guessing UTC moves sessions to the wrong Manila day.
            if (input.StartedAt is { Kind: DateTimeKind.Unspecified })
            {
                v.Add("startedAt", "Start time must include a UTC offset, e.g. 2026-03-10T14:00:00+08:00.");
            }

            if (input.EndedAt is { Kind: DateTimeKind.Unspecified })
            {
                v.Add("endedAt", "End time must include a UTC offset, e.g. 2026-03-10T14:25:00+08:00.");
            }

            if (input.StartedAt is { } s && input.EndedAt is { } e && e <= s)
            {
                v.Add("endedAt", "End time must be after start time.");
            }

            if (input.PlannedMinutes is null or < 1 or > 600)
            {
                v.Add("plannedMinutes", "Planned minutes must be between 1 and 600.");
            }

            if (input.TaskId is { } taskId && !await db.Tasks.AnyAsync(t => t.Id == taskId))
            {
                v.Add("taskId", $"Unknown task {taskId}.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var session = new FocusSession
            {
                CourseCode = string.IsNullOrWhiteSpace(input.CourseCode) ? null : input.CourseCode,
                TaskId = input.TaskId,
                StartedAt = Utc.Normalize(input.StartedAt!.Value),
                EndedAt = Utc.Normalize(input.EndedAt!.Value),
                PlannedMinutes = input.PlannedMinutes!.Value,
                Completed = input.Completed ?? false,
            };
            db.FocusSessions.Add(session);
            await db.SaveChangesAsync();
            return Results.Created($"/api/focus/{session.Id}", session);
        });

        group.MapGet("/", async (NoxynDbContext db, string? from, string? to) =>
        {
            var v = new Validator();
            var fromUtc = ParseDate(v, "from", from);
            var toUtc = ParseDate(v, "to", to);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            return Results.Ok(await Query(db, fromUtc, toUtc).OrderBy(s => s.StartedAt).ThenBy(s => s.Id).ToListAsync());
        });

        group.MapGet("/stats", async (NoxynDbContext db, string? from, string? to) =>
        {
            var v = new Validator();
            var fromUtc = ParseDate(v, "from", from);
            var toUtc = ParseDate(v, "to", to);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            return Results.Ok(FocusStats.Compute(await Query(db, fromUtc, toUtc).ToListAsync()));
        });
    }

    /// <summary>Sessions are matched by start time: from is inclusive, to is exclusive.</summary>
    private static IQueryable<FocusSession> Query(NoxynDbContext db, DateTime? from, DateTime? to)
    {
        var query = db.FocusSessions.AsNoTracking().AsQueryable();
        if (from is { } f)
        {
            query = query.Where(s => s.StartedAt >= f);
        }

        if (to is { } t)
        {
            query = query.Where(s => s.StartedAt < t);
        }

        return query;
    }

    private static DateTime? ParseDate(Validator v, string field, string? value)
    {
        if (string.IsNullOrEmpty(value))
        {
            return null;
        }

        // RoundtripKind leaves a time without an offset as Unspecified, so it can be refused.
        if (DateTime.TryParse(value, CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out var parsed))
        {
            if (parsed.Kind != DateTimeKind.Unspecified)
            {
                return parsed.ToUniversalTime();
            }

            v.Add(field, "Must include a UTC offset, e.g. 2026-03-10T00:00:00+08:00.");
            return null;
        }

        v.Add(field, "Must be an ISO 8601 date.");
        return null;
    }
}
