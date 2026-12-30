using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Domain;

public sealed record FocusBlock(DateTime StartAt, int Minutes);

/// <summary>
/// Suggests focus blocks for the days before an exam: one a day during the last week, two a day during the last three
/// days. Each takes the first free time from a fixed list, evening first, that is still ahead and clear of classes.
/// </summary>
public static class ExamBlocks
{
    public const int Minutes = 50;
    private const int DaysAhead = 7;
    private const int IntenseDays = 3;

    private static readonly TimeOnly[] Starts = [new(19, 0), new(16, 0), new(13, 0), new(10, 0)];

    public static List<FocusBlock> Suggest(DateTime now, DateTime examAt, ClassCalendar classes)
    {
        var today = TaskSeriesEndpoints.ManilaDate(now);
        var exam = TaskSeriesEndpoints.ManilaDate(examAt);
        var blocks = new List<FocusBlock>();
        for (var left = Math.Min(DaysAhead, exam.DayNumber - today.DayNumber); left >= 1; left--)
        {
            var date = exam.AddDays(-left);
            var meetings = classes.On(date).Select(s => (Start: ClassCalendar.Time(s.StartTime), End: ClassCalendar.Time(s.EndTime))).ToList();
            blocks.AddRange(Starts
                .Where(start => !meetings.Any(m => m.Start < start.AddMinutes(Minutes) && start < m.End))
                .Select(start => new FocusBlock(TaskSeriesEndpoints.ToUtc(date, start), Minutes))
                .Where(b => b.StartAt >= now)
                .Take(left <= IntenseDays ? 2 : 1)
                .OrderBy(b => b.StartAt));
        }

        return blocks;
    }
}
