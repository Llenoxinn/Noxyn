using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public sealed record DayLoad(DateOnly Date, double ClassHours, List<TaskItem> Tasks);

/// <summary>
/// One Manila week, Monday to Sunday, and the week after it. Finished: completed that week. Slipped: due that week, the
/// time has passed, and still open. CardsDue counts cards due now; CardsDueByNextWeek adds those due before the next week ends.
/// </summary>
public sealed record WeeklyReview(
    DateOnly WeekStart, DateOnly WeekEnd, List<TaskItem> Finished, List<TaskItem> Slipped, FocusStatsResult Study,
    int CardsDue, int CardsDueByNextWeek, List<DayLoad> NextWeek);

public static class WeeklyEndpoints
{
    public static void MapWeeklyEndpoints(this IEndpointRouteBuilder app)
    {
        // ?date= is any Manila date in the week; without it, today's week.
        app.MapGet("/api/weekly", async (string? date, NoxynDbContext db, TimeProvider clock) =>
        {
            var now = clock.GetUtcNow().UtcDateTime;
            var day = TaskSeriesEndpoints.ManilaDate(now);
            if (!string.IsNullOrEmpty(date)
                && (!DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out day) || day.Year is < 2000 or > 2100))
            {
                var v = new Validator();
                v.Add("date", "Date must look like 2026-03-06.");
                return v.ToResult();
            }

            var monday = day.AddDays(-(((int)day.DayOfWeek + 6) % 7));
            var from = Midnight(monday);
            var to = Midnight(monday.AddDays(7));
            var nextTo = Midnight(monday.AddDays(14));

            var tasks = db.Tasks.AsNoTracking();
            var finished = await tasks.Where(t => t.CompletedAt >= from && t.CompletedAt < to).OrderBy(t => t.CompletedAt).ThenBy(t => t.Id).ToListAsync();
            var slipped = await tasks.Where(t => t.CompletedAt == null && t.DueAt >= from && t.DueAt < to && t.DueAt < now).OrderBy(t => t.DueAt).ThenBy(t => t.Id).ToListAsync();
            var coming = await tasks.Where(t => t.CompletedAt == null && t.DueAt >= to && t.DueAt < nextTo).OrderBy(t => t.DueAt).ThenBy(t => t.Id).ToListAsync();
            var sessions = await db.FocusSessions.AsNoTracking().Where(s => s.StartedAt >= from && s.StartedAt < to).ToListAsync();
            var cardsDue = await db.ReviewCards.CountAsync(c => c.DueAt <= now);
            var cardsByNextWeek = await db.ReviewCards.CountAsync(c => c.DueAt <= now || c.DueAt < nextTo);

            var semester = await SemesterEndpoints.GetAsync(db);
            var classes = new ClassCalendar(await db.ScheduleSlots.AsNoTracking().ToListAsync(), semester.StartDate, semester.EndDate);
            var tasksByDay = coming.ToLookup(t => TaskSeriesEndpoints.ManilaDate(t.DueAt!.Value));
            var nextWeek = Enumerable.Range(7, 7).Select(i => monday.AddDays(i))
                .Select(d => new DayLoad(d, classes.On(d).Sum(ClassCalendar.Hours), [.. tasksByDay[d]]))
                .ToList();

            return Results.Ok(new WeeklyReview(monday, monday.AddDays(6), finished, slipped, FocusStats.Compute(sessions), cardsDue, cardsByNextWeek, nextWeek));
        });
    }

    private static DateTime Midnight(DateOnly manilaDate) => TaskSeriesEndpoints.ToUtc(manilaDate, TimeOnly.MinValue);
}
