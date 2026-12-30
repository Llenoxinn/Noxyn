namespace Noxyn.Api.Dojo;

public record DojoRung(string Category, int Solved, int Total, List<int>? Levels = null);

public record DojoHeatDay(string Date, int Count);

public record DojoPlatformCount(string Platform, int Solved, int Attempted, int Stuck);

public static class DojoStats
{
    public const int HeatmapDays = 26 * 7;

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

    /// <summary>Solved challenges out of all challenges, per category in catalog order, e.g. "Pwn 7/40".</summary>
    public static List<DojoRung> Rungs(IEnumerable<DojoItem> items, IEnumerable<DojoCheckIn> checkIns)
    {
        var latest = Latest(checkIns);
        var challenges = items.Where(i => i.Kind == "challenge").ToList();
        return [.. DojoVocab.Categories.Select(c =>
        {
            var inCategory = challenges.Where(i => i.Category == c).ToList();
            var levels = inCategory
                .Select(i => (Item: i, CheckIn: latest.GetValueOrDefault(i.Id)))
                .Where(x => x.CheckIn?.Status == "solved")
                .OrderBy(x => x.CheckIn!.CreatedAt)
                .ThenBy(x => x.CheckIn!.Id)
                .Select(x => x.Item.Difficulty)
                .ToList();
            return new DojoRung(c, levels.Count, inCategory.Count, levels);
        })];
    }

    /// <summary>Reflected check-ins per Manila day over the last 26 weeks, today included; days with none are left out.</summary>
    public static List<DojoHeatDay> Heatmap(IEnumerable<DojoCheckIn> checkIns, DateOnly today)
    {
        var from = today.AddDays(-(HeatmapDays - 1));
        return [.. checkIns.Where(Reflected)
            .GroupBy(c => c.Date)
            .Where(g => DojoClock.Parse(g.Key) >= from && DojoClock.Parse(g.Key) <= today)
            .OrderBy(g => g.Key, StringComparer.Ordinal)
            .Select(g => new DojoHeatDay(g.Key, g.Count()))];
    }

    /// <summary>Per platform, by each item's latest check-in: solved; attempted once (resurfacing); stuck = attempted twice or more and still unsolved. Setup items and writeups are left out.</summary>
    public static List<DojoPlatformCount> Platforms(IEnumerable<DojoItem> items, IEnumerable<DojoCheckIn> checkIns)
    {
        var all = checkIns.ToList();
        var latest = Latest(all);
        var attempts = all.Where(c => c.Status == "attempted").GroupBy(c => c.ItemId).ToDictionary(g => g.Key, g => g.Count());
        return [.. items.Where(i => i.Kind is "challenge" or "lesson" && latest.ContainsKey(i.Id))
            .GroupBy(i => i.Platform)
            .Select(g => new DojoPlatformCount(g.Key,
                g.Count(i => latest[i.Id].Status == "solved"),
                g.Count(i => latest[i.Id].Status == "attempted" && attempts.GetValueOrDefault(i.Id) < 2),
                g.Count(i => latest[i.Id].Status == "attempted" && attempts.GetValueOrDefault(i.Id) >= 2)))
            .Where(p => p.Solved + p.Attempted + p.Stuck > 0)
            .OrderByDescending(p => p.Solved).ThenBy(p => p.Platform, StringComparer.Ordinal)];
    }

    /// <summary>Each item's state is its latest check-in.</summary>
    public static Dictionary<string, DojoCheckIn> Latest(IEnumerable<DojoCheckIn> checkIns) => checkIns
        .GroupBy(c => c.ItemId)
        .ToDictionary(g => g.Key, g => g.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id).Last());
}
