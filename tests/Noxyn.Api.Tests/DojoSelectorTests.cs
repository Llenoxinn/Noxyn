using Noxyn.Api.Dojo;

namespace Noxyn.Api.Tests;

/// <summary>The daily flow rules from m7-dojo.md, on a small hand-made catalog.</summary>
public class DojoSelectorTests
{
    // 2026-12-14 is a Monday in ISO week 51 (odd).
    private static readonly DateOnly Mon = new(2026, 12, 14);

    private static DojoItem I(string id, string category, string kind = "challenge", int rung = 1, int difficulty = 1, string[]? requires = null, string[]? pairs = null, string? writeupUrl = null)
        => new() { Id = id, Kind = kind, Category = category, Platform = "p", Title = id, Url = $"https://x/{id}", Learn = "l", Rung = rung, Difficulty = difficulty, Requires = [.. requires ?? []], Pairs = [.. pairs ?? []], WriteupUrl = writeupUrl, Source = "seed" };

    private static DojoCheckIn C(string item, DateOnly date, string status, string? learned = "x")
        => new() { ItemId = item, Date = date.ToString("yyyy-MM-dd"), Status = status, Learned = learned, CreatedAt = date.ToDateTime(TimeOnly.MinValue) };

    private static List<DojoItem> Catalog() =>
    [
        I("w1", "web", rung: 1), I("w2", "web", rung: 2), I("w3", "web", rung: 3),
        I("f1", "forensics"), I("p1", "pwn"), I("r1", "reversing"),
        I("s1", "stego"), I("o1", "osint"),
        I("wu-w", "web", "writeup"), I("wu-f", "forensics", "writeup"),
    ];

    private static DojoInput Input(List<DojoItem>? items = null, List<DojoCheckIn>? checkIns = null, DateOnly? today = null, string[]? setup = null, int count = 2, string[]? dead = null, List<DojoShown>? shown = null)
        => new(items ?? Catalog(), checkIns ?? [], (dead ?? []).ToHashSet(), new DojoSettings { ChallengeCount = count, Setup = [.. setup ?? []] }, shown ?? [], today ?? Mon);

    private static string[] Ids(DojoPlan plan, string slot) => [.. plan.Items.Where(i => i.Slot == slot).Select(i => i.ItemId)];

    // --- category by weekday ---

    [Theory]
    [InlineData(0, "web")]
    [InlineData(1, "forensics")]
    [InlineData(2, "pwn")]
    [InlineData(3, "reversing")]
    public void Weekdays_map_to_focus_categories(int offset, string expected)
        => Assert.Equal(expected, DojoSelector.CategoryFor(Input(today: Mon.AddDays(offset))));

    [Fact]
    public void Friday_alternates_stego_and_osint_by_iso_week()
    {
        Assert.Equal("osint", DojoSelector.CategoryFor(Input(today: Mon.AddDays(4))));  // week 51, odd
        Assert.Equal("stego", DojoSelector.CategoryFor(Input(today: Mon.AddDays(11)))); // week 52, even
        // 2026 has 53 ISO weeks: the alternation carries on instead of restarting at week 1.
        Assert.Equal("osint", DojoSelector.CategoryFor(Input(today: new DateOnly(2027, 1, 1))));  // 2026-W53
        Assert.Equal("stego", DojoSelector.CategoryFor(Input(today: new DateOnly(2027, 1, 8))));  // 2027-W01
        Assert.Equal("osint", DojoSelector.CategoryFor(Input(today: new DateOnly(2027, 1, 15)))); // 2027-W02
    }

    [Fact]
    public void Saturday_picks_the_weakest_focus_category_with_ties_in_monday_order()
    {
        var sat = Mon.AddDays(5);
        Assert.Equal("web", DojoSelector.CategoryFor(Input(today: sat))); // all at 0%: Monday's category wins

        // web 1/3 solved, forensics/pwn/reversing 1/1 solved -> web is weakest even though it has a solve.
        var solved = new[] { "w1", "f1", "p1", "r1" }.Select(id => C(id, Mon, "solved")).ToList();
        Assert.Equal("web", DojoSelector.CategoryFor(Input(checkIns: solved, today: sat)));

        // forensics 0/1, web 1/3 -> forensics.
        var solved2 = new[] { "w1", "p1", "r1" }.Select(id => C(id, Mon, "solved")).ToList();
        Assert.Equal("forensics", DojoSelector.CategoryFor(Input(checkIns: solved2, today: sat)));
    }

    [Fact]
    public void Sunday_is_review()
        => Assert.Equal("review", DojoSelector.CategoryFor(Input(today: Mon.AddDays(6))));

    [Fact]
    public void A_category_with_nothing_left_falls_back_to_the_weakest()
    {
        var checkIns = new[] { "f1" }.Select(id => C(id, Mon, "solved")).ToList();
        var plan = DojoSelector.Plan(Input(checkIns: checkIns, today: Mon.AddDays(1)), "solve", null); // Tuesday: forensics is done
        Assert.Equal("web", plan.Category);
        Assert.Equal(["w1", "w2"], Ids(plan, "challenge"));
    }

    [Fact]
    public void The_category_override_wins()
        => Assert.Equal("pwn", DojoSelector.Plan(Input(), "solve", "pwn").Category);

    // --- modes and the ladder ---

    [Fact]
    public void Solve_takes_the_lowest_rungs_and_one_writeup()
    {
        var plan = DojoSelector.Plan(Input(count: 2), "solve", null);
        Assert.Equal("solve", plan.Mode);
        Assert.Equal(["w1", "w2"], Ids(plan, "challenge"));
        Assert.Equal(["wu-w"], Ids(plan, "writeup"));
    }

    [Fact]
    public void The_ladder_skips_solved_items_dead_links_and_items_skipped_today()
    {
        var checkIns = new List<DojoCheckIn> { C("w1", Mon.AddDays(-1), "solved"), C("w2", Mon, "skipped", null) };
        var plan = DojoSelector.Plan(Input(checkIns: checkIns, count: 1), "solve", null);
        Assert.Equal(["w3"], Ids(plan, "challenge"));

        // A skip from yesterday no longer counts.
        var yesterday = new List<DojoCheckIn> { C("w1", Mon.AddDays(-1), "skipped", null) };
        Assert.Equal(["w1"], Ids(DojoSelector.Plan(Input(checkIns: yesterday, count: 1), "solve", null), "challenge"));

        Assert.Equal(["w2"], Ids(DojoSelector.Plan(Input(dead: ["w1"], count: 1), "solve", null), "challenge"));
    }

    [Fact]
    public void The_suggested_category_is_the_one_the_plan_uses()
    {
        // Monday is web, but web is all solved: the suggestion already names the fallback.
        var solved = new[] { "w1", "w2", "w3" }.Select(id => C(id, Mon.AddDays(-1), "solved")).ToList();
        var input = Input(checkIns: solved);
        Assert.Equal("web", DojoSelector.CategoryFor(input));
        Assert.Equal("forensics", DojoSelector.ResolveCategory(input));
        Assert.Equal(DojoSelector.ResolveCategory(input), DojoSelector.Plan(input, "solve", null).Category);
    }

    [Fact]
    public void Learn_takes_a_lesson_and_its_easiest_unsolved_pair()
    {
        var items = Catalog();
        items.Add(I("l1", "web", "lesson", pairs: ["w3", "w2"]));
        items.First(i => i.Id == "w3").Difficulty = 1;
        items.First(i => i.Id == "w2").Difficulty = 2;
        var plan = DojoSelector.Plan(Input(items: items), "learn", null);
        Assert.Equal(["l1"], Ids(plan, "lesson"));
        Assert.Equal(["w3"], Ids(plan, "challenge"));
        Assert.Single(Ids(plan, "writeup"));
    }

    [Fact]
    public void Light_is_one_writeup_only()
    {
        var plan = DojoSelector.Plan(Input(), "light", null);
        Assert.Equal(["wu-w"], plan.Items.Select(i => i.ItemId));
    }

    [Fact]
    public void The_writeup_slot_falls_back_to_any_category_and_skips_read_ones()
    {
        var read = new List<DojoCheckIn> { C("wu-w", Mon.AddDays(-1), "solved") };
        Assert.Equal(["wu-f"], Ids(DojoSelector.Plan(Input(checkIns: read), "solve", null), "writeup"));
    }

    // --- requires and the setup fallback ---

    [Fact]
    public void Items_whose_requires_are_not_ticked_are_skipped()
    {
        var items = Catalog();
        items.First(i => i.Id == "w1").Requires = ["burp"];
        items.Add(I("setup-burp", "web", "setup", rung: 0));
        Assert.Equal(["w2"], Ids(DojoSelector.Plan(Input(items: items, count: 1), "solve", null), "challenge"));
        Assert.Equal(["w1"], Ids(DojoSelector.Plan(Input(items: items, count: 1, setup: ["burp"]), "solve", null), "challenge"));

        // Solving the setup item ticks its value too.
        var solvedSetup = new List<DojoCheckIn> { C("setup-burp", Mon.AddDays(-1), "solved") };
        Assert.Equal(["w1"], Ids(DojoSelector.Plan(Input(items: items, checkIns: solvedSetup, count: 1), "solve", null), "challenge"));
    }

    [Fact]
    public void When_everything_is_blocked_the_most_blocking_setup_item_is_offered()
    {
        List<DojoItem> items =
        [
            I("p1", "pwn", rung: 1, requires: ["gdb", "linux"]),
            I("p2", "pwn", rung: 2, requires: ["gdb"]),
            I("setup-linux", "pwn", "setup", rung: 0),
            I("setup-gdb", "pwn", "setup", rung: 0, requires: ["linux"]),
        ];
        // gdb blocks 2 items, linux 1 -> gdb wins, but setup-gdb needs linux, so linux is offered.
        var plan = DojoSelector.Plan(Input(items: items, today: Mon.AddDays(2)), "solve", null);
        Assert.Equal(["setup-linux"], Ids(plan, "setup"));
        Assert.Empty(Ids(plan, "challenge"));

        var withLinux = DojoSelector.Plan(Input(items: items, today: Mon.AddDays(2), setup: ["linux"]), "solve", null);
        Assert.Equal(["setup-gdb"], Ids(withLinux, "setup"));
    }

    [Fact]
    public void Accounts_without_setup_items_are_reported_instead()
    {
        List<DojoItem> items = [I("w1", "web", requires: ["account:portswigger"])];
        var plan = DojoSelector.Plan(Input(items: items), "solve", null);
        Assert.Empty(plan.Items);
        Assert.Equal(["account:portswigger"], plan.BlockedBy);
    }

    // --- two strikes ---

    [Fact]
    public void An_attempted_item_resurfaces_three_manila_days_later_ahead_of_the_ladder()
    {
        var attempted = new List<DojoCheckIn> { C("p1", Mon, "attempted") }; // Monday
        Assert.DoesNotContain("p1", Ids(DojoSelector.Plan(Input(checkIns: attempted, today: Mon.AddDays(2)), "solve", null), "challenge"));

        var thursday = DojoSelector.Plan(Input(checkIns: attempted, today: Mon.AddDays(3)), "solve", null); // reversing day
        Assert.Equal(["p1", "r1"], Ids(thursday, "challenge"));
        Assert.Equal(["wu-w"], Ids(thursday, "writeup")); // strike 1: no writeup unlock
    }

    [Fact]
    public void A_second_attempt_unlocks_the_writeup_once()
    {
        var items = Catalog();
        items.First(i => i.Id == "p1").WriteupUrl = "https://solution";
        var twice = new List<DojoCheckIn> { C("p1", Mon, "attempted"), C("p1", Mon.AddDays(3), "attempted") };
        var plan = DojoSelector.Plan(Input(items: items, checkIns: twice, today: Mon.AddDays(4)), "solve", null);
        Assert.Equal(["p1"], Ids(plan, "writeup"));
        Assert.DoesNotContain("p1", Ids(plan, "challenge"));

        var shown = new List<DojoShown> { new(Mon.AddDays(4).ToString("yyyy-MM-dd"), "p1", "writeup") };
        var later = DojoSelector.Plan(Input(items: items, checkIns: twice, today: Mon.AddDays(5), shown: shown), "solve", null);
        Assert.NotEqual(["p1"], Ids(later, "writeup"));
    }

    [Fact]
    public void Sunday_review_shows_due_items_or_goes_light()
    {
        var sun = Mon.AddDays(6);
        var plan = DojoSelector.Plan(Input(today: sun), "solve", null);
        Assert.Equal("light", plan.Mode);
        Assert.Equal(["wu-w"], plan.Items.Select(i => i.ItemId));

        var due = new List<DojoCheckIn> { C("p1", Mon.AddDays(2), "attempted") };
        var review = DojoSelector.Plan(Input(checkIns: due, today: sun), "solve", null);
        Assert.Equal("review", review.Category);
        Assert.Equal(["p1"], Ids(review, "challenge"));
    }

    // --- reroll ---

    [Fact]
    public void Reroll_swaps_for_the_next_eligible_item_in_the_same_slot()
    {
        var input = Input(count: 2);
        var plan = DojoSelector.Plan(input, "solve", null);
        Assert.Equal(["w3", "w2", "wu-w"], DojoSelector.Reroll(input, plan, "w1")!.Select(i => i.ItemId));
        Assert.Equal(["w1", "w2", "wu-f"], DojoSelector.Reroll(input, plan, "wu-w")!.Select(i => i.ItemId));
    }

    [Fact]
    public void Learn_reroll_keeps_the_challenge_paired_with_the_lesson()
    {
        var items = Catalog();
        items.Add(I("w4", "web", rung: 4));
        items.Add(I("l1", "web", "lesson", rung: 1, pairs: ["w3", "w2"]));
        items.Add(I("l2", "web", "lesson", rung: 2, pairs: ["w4"]));
        items.First(i => i.Id == "w3").Difficulty = 1;
        items.First(i => i.Id == "w2").Difficulty = 2;
        var input = Input(items: items);
        var plan = DojoSelector.Plan(input, "learn", null);
        Assert.Equal(["l1", "w3"], plan.Items.Where(i => i.Slot != "writeup").Select(i => i.ItemId));

        // The challenge moves to the lesson's next pair, not the next ladder rung (w1).
        Assert.Equal(["l1", "w2"], DojoSelector.Reroll(input, plan, "w3")!.Where(i => i.Slot != "writeup").Select(i => i.ItemId));

        // A new lesson brings its own pair.
        Assert.Equal(["l2", "w4"], DojoSelector.Reroll(input, plan, "l1")!.Where(i => i.Slot != "writeup").Select(i => i.ItemId));

        // A new lesson with no open pair drops the challenge rather than keeping the old lesson's pair.
        items.First(i => i.Id == "l2").Pairs = [];
        Assert.Equal(["l2"], DojoSelector.Reroll(Input(items: items), plan, "l1")!.Where(i => i.Slot != "writeup").Select(i => i.ItemId));
    }

    // --- clock and streak ---

    [Fact]
    public void The_manila_date_turns_at_16_00_utc()
    {
        Assert.Equal(new DateOnly(2026, 12, 14), DojoClock.ManilaDate(new DateTimeOffset(2026, 12, 14, 15, 59, 0, TimeSpan.Zero)));
        Assert.Equal(new DateOnly(2026, 12, 15), DojoClock.ManilaDate(new DateTimeOffset(2026, 12, 14, 16, 0, 0, TimeSpan.Zero)));
    }

    [Fact]
    public void The_streak_is_lenient_about_today_and_resets_after_a_missed_day()
    {
        var days = new List<DojoCheckIn> { C("w1", Mon.AddDays(-3), "solved"), C("w2", Mon.AddDays(-1), "attempted"), C("wu-w", Mon.AddDays(-2), "solved") };
        Assert.Equal(3, DojoStats.Streak(days, Mon)); // today empty does not break it yet

        days.Add(C("w3", Mon, "solved"));
        Assert.Equal(4, DojoStats.Streak(days, Mon));

        var gap = new List<DojoCheckIn> { C("w1", Mon.AddDays(-3), "solved"), C("w2", Mon.AddDays(-1), "solved") };
        Assert.Equal(1, DojoStats.Streak(gap, Mon));

        // A skip has no reflection and does not count.
        Assert.Equal(0, DojoStats.Streak([C("w1", Mon.AddDays(-1), "skipped", null)], Mon));
    }
}
