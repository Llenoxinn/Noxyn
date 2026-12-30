using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public sealed record AbsenceInput(string? CourseCode, DateOnly? Date, double? Hours, string? Note);

public sealed record AbsenceLimitInput(double? Percent, double? ClassHours);

/// <summary>
/// Where a course stands. Status: ok; near (missing one more meeting would pass the limit); over (already passed);
/// unknown (no class hours yet, so there is no limit to compare with).
/// </summary>
public sealed record AbsenceSummary(
    string CourseCode, double Percent, double? ClassHours, bool ClassHoursTyped,
    double? LimitHours, double UsedHours, double? RemainingHours, string Status, List<Absence> Absences);

public static class AbsenceRules
{
    /// <summary>Used when a course has no scheduled class to measure "one more meeting" by.</summary>
    private const double UsualMeeting = 1.5;

    public static AbsenceSummary Summarize(string courseCode, AbsenceLimit? limit, ClassCalendar calendar, IReadOnlyList<ScheduleSlot> slots, List<Absence> absences)
    {
        var percent = limit?.Percent ?? AbsenceLimit.DefaultPercent;
        var classHours = limit?.ClassHours ?? (calendar.TotalHours(courseCode) is { } total ? Math.Round(total, 2) : null);
        var used = Math.Round(absences.Sum(a => a.Hours), 2);
        double? allowed = classHours is { } hours ? Math.Round(hours * percent / 100, 2) : null;
        double? left = allowed is { } max ? Math.Round(max - used, 2) : null;
        var next = slots.Where(s => s.CourseCode == courseCode).Select(ClassCalendar.Hours).DefaultIfEmpty(UsualMeeting).Max();
        var status = left switch
        {
            null => "unknown",
            < 0 => "over",
            { } l when l < next => "near",
            _ => "ok",
        };
        return new AbsenceSummary(courseCode, percent, classHours, limit?.ClassHours is not null, allowed, used, left, status, absences);
    }
}

public static class AbsenceEndpoints
{
    public static void MapAbsenceEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/absences");

        // One entry per semester course, in course order.
        group.MapGet("/", async (NoxynDbContext db) =>
        {
            var slots = await db.ScheduleSlots.AsNoTracking().ToListAsync();
            var semester = await SemesterEndpoints.GetAsync(db);
            var calendar = new ClassCalendar(slots, semester.StartDate, semester.EndDate);
            var limits = await db.AbsenceLimits.AsNoTracking().ToDictionaryAsync(l => l.CourseCode);
            var absences = (await db.Absences.AsNoTracking().OrderByDescending(a => a.Date).ThenByDescending(a => a.Id).ToListAsync()).ToLookup(a => a.CourseCode);
            return CourseSeed.All.Where(c => c.Type != CourseType.Practice)
                .Select(c => AbsenceRules.Summarize(c.Code, limits.GetValueOrDefault(c.Code), calendar, slots, [.. absences[c.Code]]));
        });

        group.MapPost("/", async (AbsenceInput input, NoxynDbContext db) =>
        {
            var v = new Validator();
            SemesterCourse(v, input.CourseCode);
            if (input.Date is null)
            {
                v.Add("date", "Date is required.");
            }

            if (input.Hours is not (> 0 and <= 24))
            {
                v.Add("hours", "Hours must be more than 0 and at most 24.");
            }

            v.MaxLength("note", "Note", input.Note, 200);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var absence = new Absence
            {
                CourseCode = input.CourseCode!,
                Date = input.Date!.Value,
                Hours = input.Hours!.Value,
                Note = string.IsNullOrWhiteSpace(input.Note) ? null : input.Note.Trim(),
            };
            db.Absences.Add(absence);
            await db.SaveChangesAsync();
            return Results.Created($"/api/absences/{absence.Id}", absence);
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db) =>
            await db.Absences.Where(a => a.Id == id).ExecuteDeleteAsync() == 0 ? Results.NotFound() : Results.NoContent());

        group.MapPut("/limits/{courseCode}", async (string courseCode, AbsenceLimitInput input, NoxynDbContext db) =>
        {
            var v = new Validator();
            SemesterCourse(v, courseCode);
            if (input.Percent is not (>= 0 and <= 100))
            {
                v.Add("percent", "The limit must be between 0 and 100 percent.");
            }

            if (input.ClassHours is not (null or (> 0 and <= 1000)))
            {
                v.Add("classHours", "Class hours must be more than 0 and at most 1000, or empty to use the schedule.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var limit = await db.AbsenceLimits.FindAsync(courseCode);
            if (limit is null)
            {
                limit = new AbsenceLimit { CourseCode = courseCode };
                db.AbsenceLimits.Add(limit);
            }

            limit.Percent = input.Percent!.Value;
            limit.ClassHours = input.ClassHours;
            await db.SaveChangesAsync();
            return Results.Ok(limit);
        });
    }

    private static void SemesterCourse(Validator v, string? code)
    {
        if (!CourseSeed.All.Any(c => c.Code == code && c.Type != CourseType.Practice))
        {
            v.Add("courseCode", $"Unknown semester course '{code}'.");
        }
    }
}
