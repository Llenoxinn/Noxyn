using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record FocusCourseMinutes(string? CourseCode, int Minutes);

public record FocusDayMinutes(string Date, int Minutes);

public record FocusStatsResult(int TotalMinutes, IReadOnlyList<FocusCourseMinutes> ByCourse, IReadOnlyList<FocusDayMinutes> ByDay);

/// <summary>Sums focus time per course and per Manila calendar day (a session counts on the day it started).</summary>
public static class FocusStats
{
    private static readonly TimeSpan ManilaOffset = TimeSpan.FromHours(8);

    public static FocusStatsResult Compute(IEnumerable<FocusSession> sessions)
    {
        var list = sessions.Select(s => (s.CourseCode, s.StartedAt, Seconds: (s.EndedAt - s.StartedAt).TotalSeconds)).ToList();

        var byCourse = list
            .GroupBy(s => s.CourseCode)
            .Select(g => new FocusCourseMinutes(g.Key, ToMinutes(g.Sum(s => s.Seconds))))
            .OrderByDescending(c => c.Minutes).ThenBy(c => c.CourseCode, StringComparer.Ordinal)
            .ToList();

        var byDay = list
            .GroupBy(s => ManilaDate(s.StartedAt))
            .Select(g => new FocusDayMinutes(g.Key, ToMinutes(g.Sum(s => s.Seconds))))
            .OrderBy(d => d.Date, StringComparer.Ordinal)
            .ToList();

        return new FocusStatsResult(ToMinutes(list.Sum(s => s.Seconds)), byCourse, byDay);
    }

    public static string ManilaDate(DateTime utc)
        => DateTime.SpecifyKind(utc, DateTimeKind.Utc).Add(ManilaOffset).ToString("yyyy-MM-dd");

    private static int ToMinutes(double seconds) => (int)Math.Round(seconds / 60, MidpointRounding.AwayFromZero);
}
