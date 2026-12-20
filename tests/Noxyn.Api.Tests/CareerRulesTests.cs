using Noxyn.Api.Dojo;

namespace Noxyn.Api.Tests;

public class CareerRulesTests
{
    private static readonly DateOnly Today = new(2026, 12, 20);
    private static readonly DateTime Now = new(2026, 12, 20, 2, 0, 0, DateTimeKind.Utc);

    private static CareerItem Item(string id, string track = "offensive", string title = "T", string provider = "P", string[]? dojo = null)
        => new() { Id = id, Kind = "cert", Track = track, Provider = provider, Title = title, Url = "https://x", Level = "starter", Cost = "free", Credential = "badge", Why = "w", Dojo = [.. dojo ?? []] };

    [Fact]
    public void Moving_to_in_progress_sets_the_start_date_once()
    {
        var p = CareerRules.SetStatus(null, "c1", "in-progress", null, null, Today, Now);
        Assert.Equal("2026-12-20", p.StartedOn);

        var again = CareerRules.SetStatus(p, "c1", "in-progress", null, null, Today.AddDays(5), Now);
        Assert.Equal("2026-12-20", again.StartedOn);
    }

    [Fact]
    public void Earned_defaults_to_today_and_moving_back_clears_only_the_earned_date()
    {
        var earned = CareerRules.SetStatus(null, "c1", "earned", null, "https://badge", Today, Now);
        Assert.Equal("2026-12-20", earned.EarnedOn);
        Assert.Equal("https://badge", earned.CredentialUrl);
        Assert.Equal("https://badge", CareerRules.SetStatus(earned, "x", "earned", null, null, Today, Now).CredentialUrl);
        Assert.Null(CareerRules.SetStatus(earned, "x", "earned", null, "", Today, Now).CredentialUrl);

        var dated = CareerRules.SetStatus(null, "c1", "earned", "2026-03-01", null, Today, Now);
        Assert.Equal("2026-03-01", dated.EarnedOn);

        var back = CareerRules.SetStatus(CareerRules.SetStatus(null, "c1", "in-progress", null, null, Today, Now), "c1", "earned", null, null, Today, Now);
        back = CareerRules.SetStatus(back, "c1", "planned", null, null, Today, Now);
        Assert.Null(back.EarnedOn);
        Assert.Equal("2026-12-20", back.StartedOn);
    }

    [Fact]
    public void Prep_counts_solved_challenges_in_its_categories_within_the_dates()
    {
        List<DojoItem> items =
        [
            new() { Id = "w1", Kind = "challenge", Category = "web", Platform = "p", Title = "w1", Url = "u", Learn = "l" },
            new() { Id = "w2", Kind = "challenge", Category = "web", Platform = "p", Title = "w2", Url = "u", Learn = "l" },
            new() { Id = "w3", Kind = "challenge", Category = "web", Platform = "p", Title = "w3", Url = "u", Learn = "l" },
            new() { Id = "f1", Kind = "challenge", Category = "forensics", Platform = "p", Title = "f1", Url = "u", Learn = "l" },
            new() { Id = "wu", Kind = "writeup", Category = "web", Platform = "p", Title = "wu", Url = "u", Learn = "l" },
        ];
        DojoCheckIn C(string id, string date, string status, int order) => new() { ItemId = id, Date = date, Status = status, CreatedAt = Now.AddMinutes(order) };
        List<DojoCheckIn> checkIns =
        [
            C("w1", "2026-12-10", "solved", 1),    // counts
            C("w2", "2026-12-01", "solved", 2),    // before the start
            C("w3", "2026-12-12", "attempted", 3), // not solved
            C("f1", "2026-12-12", "solved", 4),    // other category
            C("wu", "2026-12-12", "solved", 5),    // not a challenge
        ];
        var progress = new CareerProgress { ItemId = "c1", Status = "in-progress", StartedOn = "2026-12-05" };
        Assert.Equal(1, CareerRules.PrepCount(Item("c1", dojo: ["web"]), progress, items, checkIns, Today));

        progress.EarnedOn = "2026-12-09"; // earned before w1 was solved
        Assert.Equal(0, CareerRules.PrepCount(Item("c1", dojo: ["web"]), progress, items, checkIns, Today));
        Assert.Equal(0, CareerRules.PrepCount(Item("c1"), progress, items, checkIns, Today));
    }

    [Fact]
    public void Resume_groups_by_track_newest_first_and_drops_missing_urls()
    {
        var items = new[]
        {
            Item("a", "ai", "HF Agents", "Hugging Face"),
            Item("o1", "offensive", "eJPT", "INE"),
            Item("o2", "offensive", "BSCP", "PortSwigger"),
            Item("p", "networking", "Planned", "X"),
        };
        var progress = new[]
        {
            new CareerProgress { ItemId = "a", Status = "earned", EarnedOn = "2026-11-02" },
            new CareerProgress { ItemId = "o1", Status = "earned", EarnedOn = "2026-01-15", CredentialUrl = "https://cert/ejpt" },
            new CareerProgress { ItemId = "o2", Status = "earned", EarnedOn = "2026-09-30" },
            new CareerProgress { ItemId = "p", Status = "planned" },
        };
        Assert.Equal(
            "Offensive security\nBSCP, PortSwigger (Sep 2026)\neJPT, INE (Jan 2026), https://cert/ejpt\n\nAI engineering\nHF Agents, Hugging Face (Nov 2026)",
            CareerRules.Resume(items, progress));
    }
}
