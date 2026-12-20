namespace Noxyn.Api.Dojo;

public static class DojoStats
{
    /// <summary>A day counts with one reflected check-in. Today only adds; it breaks nothing until it is over.</summary>
    public static int Streak(IEnumerable<DojoCheckIn> checkIns, DateOnly today)
    {
        var days = checkIns.Where(Reflected).Select(c => DojoClock.Parse(c.Date)).ToHashSet();
        var day = days.Contains(today) ? today : today.AddDays(-1);
        var streak = 0;
        while (days.Contains(day))
        {
            streak++;
            day = day.AddDays(-1);
        }
        return streak;
    }

    public static bool Reflected(DojoCheckIn c) => c.Status != "skipped" && !string.IsNullOrWhiteSpace(c.Learned);
}
