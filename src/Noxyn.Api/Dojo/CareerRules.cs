using System.Globalization;

namespace Noxyn.Api.Dojo;

/// <summary>Career tab rules from m7-dojo.md: status changes, the prep count and the résumé text.</summary>
public static class CareerRules
{
    private static readonly Dictionary<string, string> TrackNames = new()
    {
        ["offensive"] = "Offensive security",
        ["defensive"] = "Defensive security and forensics",
        ["networking"] = "Networking",
        ["ai"] = "AI engineering",
    };

    /// <summary>Any status can follow any other. In progress sets startedOn once; earned needs earnedOn (default today); leaving earned clears earnedOn. A null credentialUrl keeps the stored one; an empty one clears it.</summary>
    public static CareerProgress SetStatus(CareerProgress? current, string itemId, string status, string? earnedOn, string? credentialUrl, DateOnly today, DateTime now)
    {
        var p = current ?? new CareerProgress { ItemId = itemId, Status = status };
        p.Status = status;
        if (status == "in-progress")
        {
            p.StartedOn ??= DojoClock.Key(today);
        }
        if (status == "earned")
        {
            p.EarnedOn = earnedOn ?? p.EarnedOn ?? DojoClock.Key(today);
            // null keeps the stored link; an empty string clears it.
            p.CredentialUrl = credentialUrl is null ? p.CredentialUrl : string.IsNullOrWhiteSpace(credentialUrl) ? null : credentialUrl.Trim();
        }
        else
        {
            p.EarnedOn = null;
        }
        p.UpdatedAt = now;
        return p;
    }

    /// <summary>Distinct challenges in the item's Dojo categories whose latest check-in is solved, dated from startedOn through earnedOn (or today).</summary>
    public static int PrepCount(CareerItem item, CareerProgress? progress, IEnumerable<DojoItem> dojoItems, IEnumerable<DojoCheckIn> checkIns, DateOnly today)
    {
        if (progress?.StartedOn is null || item.Dojo.Count == 0)
        {
            return 0;
        }
        var from = DojoClock.Parse(progress.StartedOn);
        var to = progress.EarnedOn is null ? today : DojoClock.Parse(progress.EarnedOn);
        var eligible = dojoItems.Where(i => i.Kind == "challenge" && item.Dojo.Contains(i.Category)).Select(i => i.Id).ToHashSet();
        return checkIns.Where(c => eligible.Contains(c.ItemId))
            .GroupBy(c => c.ItemId)
            .Select(g => g.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id).Last())
            .Count(c => c.Status == "solved" && DojoClock.Parse(c.Date) >= from && DojoClock.Parse(c.Date) <= to);
    }

    /// <summary>Earned items grouped by track (offensive, defensive, networking, AI), newest first: "Title, Provider (Mon YYYY), url".</summary>
    public static string Resume(IEnumerable<CareerItem> items, IEnumerable<CareerProgress> progress)
    {
        var earned = progress.Where(p => p.Status == "earned" && p.EarnedOn is not null).ToDictionary(p => p.ItemId);
        var groups = DojoVocab.Tracks
            .Select(track => (track, rows: items.Where(i => i.Track == track && earned.ContainsKey(i.Id))
                .OrderByDescending(i => earned[i.Id].EarnedOn, StringComparer.Ordinal)
                .Select(i => Line(i, earned[i.Id]))
                .ToList()))
            .Where(g => g.rows.Count > 0)
            .Select(g => string.Join("\n", [TrackNames[g.track], .. g.rows]));
        return string.Join("\n\n", groups);
    }

    private static string Line(CareerItem item, CareerProgress p)
    {
        var month = DojoClock.Parse(p.EarnedOn!).ToString("MMM yyyy", CultureInfo.InvariantCulture);
        var line = $"{item.Title}, {item.Provider} ({month})";
        return string.IsNullOrWhiteSpace(p.CredentialUrl) ? line : $"{line}, {p.CredentialUrl}";
    }
}
