using System.Globalization;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

/// <summary>A weekly series: the task fields, the weekdays (0 = Sunday), a Manila time "HH:mm", Manila dates "yyyy-MM-dd", and optional excluded Manila dates.</summary>
public record TaskSeriesInput(
    string? Title,
    string? Details,
    string? CourseCode,
    TaskType? Type,
    Priority? Priority,
    int[]? Days,
    string? Time,
    string? StartDate,
    string? EndDate,
    string[]? ExcludeDates = null);

/// <summary>
/// Recurring tasks are stored as ordinary task rows that share a SeriesId, so every screen, focus link and export
/// keeps working unchanged. Due times are worked out in Manila time (UTC+8, no DST), so 23:59 stays 23:59 every week.
/// </summary>
public static class TaskSeriesEndpoints
{
    public const int MaxOccurrences = 200;

    private static readonly TimeSpan Manila = TimeSpan.FromHours(8);

    public static void MapTaskSeriesEndpoints(this RouteGroupBuilder tasks)
    {
        tasks.MapPost("/series", async (TaskSeriesInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var (v, dates, time) = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var seriesId = Guid.NewGuid();
            var created = dates.Select(date => new TaskItem
            {
                Title = input.Title!.Trim(),
                Details = input.Details,
                CourseCode = string.IsNullOrWhiteSpace(input.CourseCode) ? null : input.CourseCode,
                Type = input.Type!.Value,
                Priority = input.Priority!.Value,
                DueAt = ToUtc(date, time),
                SeriesId = seriesId,
                CreatedAt = now,
                UpdatedAt = now,
            }).ToList();

            db.Tasks.AddRange(created);
            await db.SaveChangesAsync();
            return Results.Created("/api/tasks", created);
        });
    }

    /// <summary>The Manila calendar date of a UTC instant.</summary>
    public static DateOnly ManilaDate(DateTime utc) => DateOnly.FromDateTime(DateTime.SpecifyKind(utc, DateTimeKind.Utc).Add(Manila));

    /// <summary>The Manila time of day of a UTC instant.</summary>
    public static TimeOnly ManilaTime(DateTime utc) => TimeOnly.FromDateTime(DateTime.SpecifyKind(utc, DateTimeKind.Utc).Add(Manila));

    /// <summary>A Manila date and time as UTC.</summary>
    public static DateTime ToUtc(DateOnly date, TimeOnly time) => new DateTimeOffset(date.ToDateTime(time), Manila).UtcDateTime;

    private static async Task<(Validator, List<DateOnly>, TimeOnly)> ValidateAsync(NoxynDbContext db, TaskSeriesInput input)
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

        var days = input.Days ?? [];
        if (days.Length == 0)
        {
            v.Add("days", "Choose at least one weekday.");
        }
        else if (days.Any(d => d is < 0 or > 6) || days.Distinct().Count() != days.Length)
        {
            v.Add("days", "Days must be different weekdays from 0 (Sunday) to 6 (Saturday).");
        }

        var time = default(TimeOnly);
        if (!TimeOnly.TryParseExact(input.Time, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out time))
        {
            v.Add("time", "Time must be HH:mm in Manila time, e.g. 23:59.");
        }

        var start = ParseDate(v, "startDate", "Start date", input.StartDate);
        var end = ParseDate(v, "endDate", "End date", input.EndDate);

        var excluded = new HashSet<DateOnly>();
        foreach (var raw in input.ExcludeDates ?? [])
        {
            if (string.IsNullOrWhiteSpace(raw))
            {
                continue;
            }

            if (DateOnly.TryParseExact(raw.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var ex))
            {
                excluded.Add(ex);
            }
            else
            {
                v.Add("excludeDates", "Excluded dates must be dates like 2026-03-06.");
                break;
            }
        }

        var dates = new List<DateOnly>();
        if (start is { } s && end is { } e)
        {
            if (e < s)
            {
                v.Add("endDate", "End date must be on or after the start date.");
            }
            else if (e.DayNumber - s.DayNumber > 366)
            {
                v.Add("endDate", "A series can last at most a year.");
            }
            else if (v.IsValid)
            {
                for (var d = s; d <= e; d = d.AddDays(1))
                {
                    if (days.Contains((int)d.DayOfWeek))
                    {
                        dates.Add(d);
                    }
                }

                if (dates.Count == 0)
                {
                    v.Add("days", "None of the chosen weekdays falls between the start and end dates.");
                }
                else if (excluded.Any(x => !dates.Contains(x)))
                {
                    v.Add("excludeDates", "Only dates of the series can be skipped.");
                }
                else
                {
                    dates = dates.Where(d => !excluded.Contains(d)).ToList();
                    if (dates.Count == 0)
                    {
                        v.Add("excludeDates", "Every date in the series was skipped. Keep at least one date.");
                    }
                    else if (dates.Count > MaxOccurrences)
                    {
                        v.Add("endDate", $"A series can have at most {MaxOccurrences} tasks. Choose an earlier end date or fewer days.");
                    }
                }
            }
        }

        return (v, dates, time);
    }

    private static DateOnly? ParseDate(Validator v, string field, string label, string? value)
    {
        if (DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
        {
            return date;
        }

        v.Add(field, $"{label} must be a date like 2026-03-06.");
        return null;
    }
}
