using System.Globalization;

namespace Noxyn.Api.Domain;

/// <summary>Which weekly classes meet on which Manila dates. A class's own first and last date win over the semester's.</summary>
public sealed class ClassCalendar(IReadOnlyList<ScheduleSlot> slots, DateOnly? semesterStart, DateOnly? semesterEnd)
{
    /// <summary>The classes on this date, earliest first.</summary>
    public IEnumerable<ScheduleSlot> On(DateOnly date) => slots
        .Where(s => s.DayOfWeek == (int)date.DayOfWeek && !(Start(s) > date) && !(End(s) < date))
        .OrderBy(s => s.StartTime, StringComparer.Ordinal);

    /// <summary>All class hours of a course from first to last meeting; null when it has no classes or one has no end in sight.</summary>
    public double? TotalHours(string courseCode)
    {
        var own = slots.Where(s => s.CourseCode == courseCode).ToList();
        if (own.Count == 0)
        {
            return null;
        }

        double total = 0;
        foreach (var s in own)
        {
            if (Start(s) is not { } start || End(s) is not { } end)
            {
                return null;
            }

            var first = start.AddDays((s.DayOfWeek - (int)start.DayOfWeek + 7) % 7);
            total += first > end ? 0 : ((end.DayNumber - first.DayNumber) / 7 + 1) * Hours(s);
        }

        return total;
    }

    public static double Hours(ScheduleSlot s) => (Time(s.EndTime) - Time(s.StartTime)).TotalHours;

    public static TimeOnly Time(string hhmm) => TimeOnly.ParseExact(hhmm, "HH:mm", CultureInfo.InvariantCulture);

    private DateOnly? Start(ScheduleSlot s) => s.StartDate ?? semesterStart;

    private DateOnly? End(ScheduleSlot s) => s.EndDate ?? semesterEnd;
}
