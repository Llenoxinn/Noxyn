using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace Noxyn.Api.Tests;

/// <summary>A clock the test can move. Starts on Monday 2026-12-14, 09:00 Manila.</summary>
public class TestClock : TimeProvider
{
    public DateTimeOffset Now { get; set; } = new(2026, 12, 14, 1, 0, 0, TimeSpan.Zero);

    public override DateTimeOffset GetUtcNow() => Now;
}

/// <summary>ApiFactory with a settable clock. Each test makes its own, so check-ins and days never leak between tests.</summary>
public class DojoFactory : ApiFactory
{
    public TestClock Clock { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);
        });
    }
}

public static class DojoLearn
{
    /// <summary>Ticks every "My setup" value, so lessons that need accounts or tools can be picked.</summary>
    public static async Task TickEverything(HttpClient client)
    {
        var settings = await (await client.GetAsync("/api/dojo/settings")).JsonAsync();
        var all = settings.GetProperty("checklist").EnumerateArray().Select(e => e.GetProperty("value").GetString()).ToArray();
        var put = await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 2, weekdayMap = settings.GetProperty("weekdayMap"), setup = all });
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
    }
}

public class DojoTodayTests
{
    private static string[] Ids(JsonElement day, string slot) =>
        [.. day.GetProperty("items").EnumerateArray().Where(i => i.GetProperty("slot").GetString() == slot).Select(i => i.GetProperty("item").GetProperty("id").GetString()!)];

    [Fact]
    public async Task Today_is_pending_until_confirmed_then_frozen()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();

        var pending = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        Assert.True(pending.GetProperty("pending").GetBoolean());
        Assert.Equal("web", pending.GetProperty("suggestedCategory").GetString());

        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });
        Assert.Equal("2026-12-14", day.GetProperty("date").GetString());
        Assert.Equal("web", day.GetProperty("category").GetString());
        Assert.Equal(["natas-0", "natas-1"], Ids(day, "challenge"));
        Assert.Single(Ids(day, "writeup"));

        // Confirming again is refused, and reading gives the same set.
        await client.PostJsonAsync("/api/dojo/today", new { mode = "light" }, HttpStatusCode.Conflict);
        var again = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        Assert.Equal(Ids(day, "challenge"), Ids(again, "challenge"));
        Assert.Equal(Ids(day, "writeup"), Ids(again, "writeup"));
    }

    [Fact]
    public async Task A_new_day_starts_at_Manila_midnight()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        f.Clock.Now = new(2026, 12, 14, 15, 59, 0, TimeSpan.Zero); // Monday 23:59 in Manila
        await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });

        f.Clock.Now = new(2026, 12, 14, 16, 0, 0, TimeSpan.Zero); // Tuesday 00:00 in Manila
        var pending = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        Assert.True(pending.GetProperty("pending").GetBoolean());
        Assert.Equal("forensics", pending.GetProperty("suggestedCategory").GetString());
    }

    [Fact]
    public async Task Category_override_and_mode_are_validated()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var bad = await client.PostJsonAsync("/api/dojo/today", new { mode = "grind", category = "crypto" }, HttpStatusCode.BadRequest);
        Assert.True(bad.GetProperty("errors").TryGetProperty("mode", out _));
        Assert.True(bad.GetProperty("errors").TryGetProperty("category", out _));

        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "light", category = "pwn" });
        Assert.Equal("pwn", day.GetProperty("category").GetString());
        Assert.Empty(Ids(day, "challenge"));
        Assert.Single(Ids(day, "writeup"));
    }

    [Fact]
    public async Task One_reroll_per_day_swaps_a_single_item_for_the_same_slot()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });

        await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = "not-in-today" }, HttpStatusCode.BadRequest);

        var rerolled = await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = "natas-1" }, HttpStatusCode.OK);
        Assert.Equal(["natas-0", "natas-2"], Ids(rerolled, "challenge"));
        Assert.True(rerolled.GetProperty("rerollUsed").GetBoolean());

        await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = "natas-0" }, HttpStatusCode.Conflict);
    }

    [Fact]
    public async Task A_lesson_reroll_brings_the_new_lesson_s_own_pair()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await DojoLearn.TickEverything(client);
        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "learn" });
        var lesson = Ids(day, "lesson").Single();

        var rerolled = await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = lesson }, HttpStatusCode.OK);
        var newLesson = Ids(rerolled, "lesson").Single();
        Assert.NotEqual(lesson, newLesson);

        // Reloaded from the database, the challenge is one of the new lesson's pairs.
        var stored = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        var lessons = await (await client.GetAsync("/api/dojo/items?kind=lesson")).JsonAsync();
        var pairs = lessons.EnumerateArray().Select(i => i.GetProperty("item")).Single(i => i.GetProperty("id").GetString() == newLesson)
            .GetProperty("pairs").EnumerateArray().Select(p => p.GetString()).ToList();
        Assert.Contains(Ids(stored, "challenge").Single(), pairs);
        Assert.Equal(Ids(rerolled, "challenge"), Ids(stored, "challenge"));
    }

    [Fact]
    public async Task A_refused_lesson_reroll_does_not_use_up_the_reroll()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await DojoLearn.TickEverything(client);
        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "learn" });
        var lesson = Ids(day, "lesson").Single();
        var pair = Ids(day, "challenge").Single();
        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = pair, status = "solved", learned = "x", minutes = 5 });

        // Swapping the lesson would drop its checked-in pair: refused, and the reroll is still available.
        await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = lesson }, HttpStatusCode.BadRequest);
        var after = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        Assert.False(after.GetProperty("rerollUsed").GetBoolean());
        Assert.Equal([lesson], Ids(after, "lesson"));
    }

    [Fact]
    public async Task Reroll_before_confirming_is_not_found()
    {
        using var f = new DojoFactory();
        var response = await f.CreateClient().PostAsJsonAsync("/api/dojo/today/reroll", new { itemId = "natas-0" });
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}

public class DojoCheckInTests
{
    [Fact]
    public async Task Solved_and_attempted_need_a_reflection_and_minutes()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();

        var solved = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved" }, HttpStatusCode.BadRequest);
        Assert.True(solved.GetProperty("errors").TryGetProperty("learned", out _));
        Assert.True(solved.GetProperty("errors").TryGetProperty("minutes", out _));

        var attempted = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "attempted", learned = "x", minutes = 20 }, HttpStatusCode.BadRequest);
        Assert.True(attempted.GetProperty("errors").TryGetProperty("stuck", out _));

        var tooLong = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = new string('a', 281), minutes = 5 }, HttpStatusCode.BadRequest);
        Assert.True(tooLong.GetProperty("errors").TryGetProperty("learned", out _));

        var unknown = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "nope", status = "maybe" }, HttpStatusCode.BadRequest);
        Assert.True(unknown.GetProperty("errors").TryGetProperty("itemId", out _));
        Assert.True(unknown.GetProperty("errors").TryGetProperty("status", out _));

        // Skipping needs nothing else.
        var skipped = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "skipped" });
        Assert.Equal("2026-12-14", skipped.GetProperty("date").GetString());

        var ok = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = "  View source first.  ", minutes = 5 });
        Assert.Equal("View source first.", ok.GetProperty("learned").GetString());
    }

    [Fact]
    public async Task Promote_makes_a_DOJO_note_from_the_template_once()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var checkIn = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "attempted", learned = "Comments leak secrets.", stuck = "Missed the HTML comment.", minutes = 15 });
        var id = checkIn.GetProperty("id").GetInt32();

        var note = await client.PostJsonAsync($"/api/dojo/checkins/{id}/promote", new { });
        Assert.Equal("DOJO", note.GetProperty("courseCode").GetString());
        Assert.StartsWith("overthewire: ", note.GetProperty("title").GetString());
        Assert.Equal(["dojo/web", "platform/overthewire"], note.GetProperty("tags").EnumerateArray().Select(t => t.GetString()));
        var body = note.GetProperty("body").GetString()!;
        Assert.Contains("- **Link:** https://", body);
        Assert.Contains("- **Category:** web", body);
        Assert.Contains("- **Status:** attempted, 15 min, 2026-12-14", body);
        Assert.Contains("## What I tried\n\nMissed the HTML comment.", body.ReplaceLineEndings("\n"));
        Assert.Contains("## The solve", body);
        Assert.Contains("## Technique learned\n\nComments leak secrets.", body.ReplaceLineEndings("\n"));

        await client.PostJsonAsync($"/api/dojo/checkins/{id}/promote", new { }, HttpStatusCode.Conflict);
        var notFound = await client.PostAsJsonAsync("/api/dojo/checkins/9999/promote", new { });
        Assert.Equal(HttpStatusCode.NotFound, notFound.StatusCode);
    }

    [Fact]
    public async Task Promoting_a_writeup_asks_for_the_stolen_technique()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "light" });
        var writeup = day.GetProperty("items")[0].GetProperty("item").GetProperty("id").GetString();
        var checkIn = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = writeup, status = "solved", learned = "Diff the patch.", minutes = 10 });
        var note = await client.PostJsonAsync($"/api/dojo/checkins/{checkIn.GetProperty("id").GetInt32()}/promote", new { });
        Assert.Contains("## Technique I'm stealing\n\nDiff the patch.", note.GetProperty("body").GetString()!.ReplaceLineEndings("\n"));
    }

    [Fact]
    public async Task Checked_in_items_show_on_today_and_cannot_be_rerolled()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });
        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = "x", minutes = 5 });

        var day = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        var first = day.GetProperty("items")[0];
        Assert.Equal("solved", first.GetProperty("checkIn").GetProperty("status").GetString());
        Assert.Equal(JsonValueKind.Null, day.GetProperty("items")[1].GetProperty("checkIn").ValueKind);

        await client.PostJsonAsync("/api/dojo/today/reroll", new { itemId = "natas-0" }, HttpStatusCode.BadRequest);
    }
}

public class DojoBrowseTests
{
    private static object Item(string title = "My lab", string kind = "challenge", string category = "web", string url = "https://example.com/lab", string[]? warnings = null, string[]? requires = null, string[]? pairs = null)
        => new { kind, category, platform = "mine", title, url, difficulty = 2, estMinutes = 30, requires = requires ?? [], learn = "IDOR by changing the id.", warnings = warnings ?? [], pairs = pairs ?? [] };

    [Fact]
    public async Task Stats_count_the_streak_rungs_heatmap_and_platforms()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        async Task CheckIn(string item, string status, string? stuck = null)
            => await client.PostJsonAsync("/api/dojo/checkins", new { itemId = item, status, learned = "x", stuck, minutes = 5 });

        f.Clock.Now = new(2026, 12, 12, 1, 0, 0, TimeSpan.Zero); // Saturday
        await CheckIn("natas-1", "attempted", "lost");
        f.Clock.Now = new(2026, 12, 13, 1, 0, 0, TimeSpan.Zero); // Sunday
        await CheckIn("natas-0", "solved");
        await CheckIn("natas-1", "attempted", "still lost");
        f.Clock.Now = new(2026, 12, 14, 1, 0, 0, TimeSpan.Zero); // Monday
        await CheckIn("natas-2", "attempted", "hmm");

        var stats = await (await client.GetAsync("/api/dojo/stats")).JsonAsync();
        Assert.Equal(3, stats.GetProperty("streak").GetInt32());
        var web = stats.GetProperty("rungs").EnumerateArray().First(r => r.GetProperty("category").GetString() == "web");
        Assert.Equal(1, web.GetProperty("solved").GetInt32());
        Assert.Equal((await (await client.GetAsync("/api/dojo/items?category=web&kind=challenge")).JsonAsync()).GetArrayLength(), web.GetProperty("total").GetInt32());
        Assert.Equal([("2026-12-12", 1), ("2026-12-13", 2), ("2026-12-14", 1)],
            stats.GetProperty("heatmap").EnumerateArray().Select(d => (d.GetProperty("date").GetString(), d.GetProperty("count").GetInt32())));
        var otw = stats.GetProperty("platforms").EnumerateArray().Single();
        Assert.Equal("overthewire", otw.GetProperty("platform").GetString());
        Assert.Equal((1, 1, 1), (otw.GetProperty("solved").GetInt32(), otw.GetProperty("attempted").GetInt32(), otw.GetProperty("stuck").GetInt32()));
    }

    [Fact]
    public async Task Rungs_include_solved_challenge_difficulties_in_chronological_solve_order()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        async Task CheckIn(string item, string status, string? stuck = null)
            => await client.PostJsonAsync("/api/dojo/checkins", new { itemId = item, status, learned = "x", stuck, minutes = 5 });

        f.Clock.Now = new(2026, 12, 12, 1, 0, 0, TimeSpan.Zero);
        await CheckIn("ps-sqli-blind-conditional", "solved"); // difficulty 4
        await CheckIn("natas-9", "attempted", "later"); // difficulty 2, not solved yet

        f.Clock.Now = new(2026, 12, 13, 1, 0, 0, TimeSpan.Zero);
        await CheckIn("natas-0", "solved"); // difficulty 1
        await CheckIn("natas-1", "attempted", "still stuck"); // excluded

        f.Clock.Now = new(2026, 12, 14, 1, 0, 0, TimeSpan.Zero);
        await CheckIn("natas-9", "solved"); // difficulty 2, latest check-in is after natas-0
        await CheckIn("ps-learn-sqli", "solved"); // lesson, excluded from challenge rungs

        var stats = await (await client.GetAsync("/api/dojo/stats")).JsonAsync();
        var rungs = stats.GetProperty("rungs").EnumerateArray().ToList();
        var web = rungs.First(r => r.GetProperty("category").GetString() == "web");
        Assert.Equal(3, web.GetProperty("solved").GetInt32());
        Assert.Equal([4, 1, 2], web.GetProperty("levels").EnumerateArray().Select(l => l.GetInt32()));

        var pwn = rungs.First(r => r.GetProperty("category").GetString() == "pwn");
        Assert.Empty(pwn.GetProperty("levels").EnumerateArray());
    }

    [Fact]
    public async Task Techniques_are_searchable_and_filtered_by_category()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = "HTML comments leak passwords.", minutes = 5 });
        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-1", status = "skipped", learned = "ignored" });

        var all = await (await client.GetAsync("/api/dojo/techniques")).JsonAsync();
        var line = Assert.Single(all.EnumerateArray());
        Assert.Equal("natas-0", line.GetProperty("itemId").GetString());
        Assert.Equal("HTML comments leak passwords.", line.GetProperty("text").GetString());

        Assert.Single((await (await client.GetAsync("/api/dojo/techniques?q=comments&category=web")).JsonAsync()).EnumerateArray());
        Assert.Empty((await (await client.GetAsync("/api/dojo/techniques?q=comments&category=pwn")).JsonAsync()).EnumerateArray());
        Assert.Empty((await (await client.GetAsync("/api/dojo/techniques?q=heap")).JsonAsync()).EnumerateArray());
    }

    [Fact]
    public async Task User_items_are_added_at_the_end_of_the_ladder_and_editable_but_seed_items_are_not()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();

        var bad = await client.PostJsonAsync("/api/dojo/items", new { kind = "puzzle", category = "crypto", url = "javascript:alert(1)", difficulty = 9 }, HttpStatusCode.BadRequest);
        foreach (var field in new[] { "title", "kind", "category", "platform", "url", "learn", "difficulty", "estMinutes" })
        {
            Assert.True(bad.GetProperty("errors").TryGetProperty(field, out _), field);
        }

        var item = await client.PostJsonAsync("/api/dojo/items", Item(warnings: ["live-malware"]));
        Assert.Equal("user-my-lab", item.GetProperty("id").GetString());
        Assert.Equal("user", item.GetProperty("source").GetString());
        Assert.Contains("vm", item.GetProperty("requires").EnumerateArray().Select(r => r.GetString()));
        var webs = (await (await client.GetAsync("/api/dojo/items?category=web&kind=challenge")).JsonAsync()).EnumerateArray().ToList();
        Assert.Equal("user-my-lab", webs[^1].GetProperty("item").GetProperty("id").GetString());
        Assert.Equal(webs.Count, item.GetProperty("rung").GetInt32());

        var twin = await client.PostJsonAsync("/api/dojo/items", Item());
        Assert.Equal("user-my-lab-2", twin.GetProperty("id").GetString());

        var edited = await client.PutAsJsonAsync("/api/dojo/items/user-my-lab", Item(title: "My renamed lab"));
        Assert.Equal(HttpStatusCode.OK, edited.StatusCode);
        Assert.Equal("My renamed lab", (await edited.JsonAsync()).GetProperty("title").GetString());

        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync("/api/dojo/items/natas-0", Item())).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/dojo/items/nope", Item())).StatusCode);
    }

    [Fact]
    public async Task Dead_links_are_flagged_skipped_by_the_selector_and_cleared()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/dojo/items/natas-0/dead-link", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/dojo/items/natas-0/dead-link", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PostAsync("/api/dojo/items/nope/dead-link", null)).StatusCode);

        var items = await (await client.GetAsync("/api/dojo/items?q=natas")).JsonAsync();
        Assert.True(items.EnumerateArray().First(i => i.GetProperty("item").GetProperty("id").GetString() == "natas-0").GetProperty("dead").GetBoolean());

        // Every flagged item is listable in one call, whatever its category.
        await client.PostAsync("/api/dojo/items/mta-2026-02-28/dead-link", null);
        var flagged = await (await client.GetAsync("/api/dojo/items?dead=true")).JsonAsync();
        Assert.Equal(["natas-0", "mta-2026-02-28"], flagged.EnumerateArray().Select(i => i.GetProperty("item").GetProperty("id").GetString()));

        var day = await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });
        Assert.DoesNotContain("natas-0", day.GetProperty("items").EnumerateArray().Select(i => i.GetProperty("item").GetProperty("id").GetString()));

        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync("/api/dojo/items/natas-0/dead-link")).StatusCode);
        items = await (await client.GetAsync("/api/dojo/items?q=natas")).JsonAsync();
        Assert.False(items.EnumerateArray().First(i => i.GetProperty("item").GetProperty("id").GetString() == "natas-0").GetProperty("dead").GetBoolean());
    }

    [Fact]
    public async Task Settings_validate_and_solving_a_setup_item_ticks_it()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var settings = await (await client.GetAsync("/api/dojo/settings")).JsonAsync();
        Assert.Equal(2, settings.GetProperty("challengeCount").GetInt32());
        Assert.Equal(7, settings.GetProperty("weekdayMap").GetArrayLength());
        var checklist = settings.GetProperty("checklist").EnumerateArray().ToList();
        var gdb = checklist.Single(e => e.GetProperty("value").GetString() == "gdb");
        Assert.Equal("setup-gdb", gdb.GetProperty("setupItemId").GetString());
        Assert.False(gdb.GetProperty("manual").GetBoolean());
        Assert.True(checklist.Single(e => e.GetProperty("value").GetString() == "account:portswigger").GetProperty("manual").GetBoolean());

        var bad = await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 9, weekdayMap = new[] { "web" }, setup = Array.Empty<string>() });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        var badMap = await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 3, weekdayMap = new[] { "web", "web", "web", "web", "web", "web", "crypto" }, setup = Array.Empty<string>() });
        Assert.Equal(HttpStatusCode.BadRequest, badMap.StatusCode);

        var put = await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 3, weekdayMap = new[] { "pwn", "forensics", "pwn", "reversing", "stego-osint", "weakest", "review" }, setup = new[] { " account:portswigger ", "account:portswigger" } });
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var saved = await put.JsonAsync();
        Assert.Equal(["account:portswigger"], saved.GetProperty("setup").EnumerateArray().Select(s => s.GetString()));

        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "setup-gdb", status = "solved", learned = "Installed pwndbg.", minutes = 20 });
        var after = await (await client.GetAsync("/api/dojo/settings")).JsonAsync();
        Assert.Equal(["account:portswigger", "gdb"], after.GetProperty("setup").EnumerateArray().Select(s => s.GetString()));

        // Leaving setup out keeps the ticks.
        var keep = await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 3, weekdayMap = new[] { "pwn", "forensics", "pwn", "reversing", "stego-osint", "weakest", "review" } });
        Assert.Equal(["account:portswigger", "gdb"], (await keep.JsonAsync()).GetProperty("setup").EnumerateArray().Select(s => s.GetString()));

        // Monday is now pwn, with 3 challenges asked for.
        var pending = await (await client.GetAsync("/api/dojo/today")).JsonAsync();
        Assert.Equal("pwn", pending.GetProperty("suggestedCategory").GetString());
    }
}

public class CareerApiTests
{
    private static object Item(string title = "My cert", string track = "ai")
        => new { kind = "cert", track, provider = "Me", title, url = "https://example.com/cert", level = "starter", cost = "free", credential = "badge", why = "Shows I ship agents.", dojo = Array.Empty<string>() };

    private static JsonElement Find(JsonElement list, string id) => list.EnumerateArray().Single(i => i.GetProperty("item").GetProperty("id").GetString() == id);

    [Fact]
    public async Task Items_filter_by_track_cost_and_level()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var all = await (await client.GetAsync("/api/dojo/career/items")).JsonAsync();
        Assert.True(all.GetArrayLength() >= 45);
        // Free options first within each track.
        var costs = new[] { "free", "free-coursera", "paid" };
        var offensive = all.EnumerateArray().Select(i => i.GetProperty("item")).Where(i => i.GetProperty("track").GetString() == "offensive")
            .Select(i => Array.IndexOf(costs, i.GetProperty("cost").GetString())).ToList();
        Assert.Equal(offensive.Order(), offensive);
        var ai = await (await client.GetAsync("/api/dojo/career/items?track=ai&cost=free")).JsonAsync();
        Assert.NotEmpty(ai.EnumerateArray());
        Assert.All(ai.EnumerateArray(), i =>
        {
            Assert.Equal("ai", i.GetProperty("item").GetProperty("track").GetString());
            Assert.Equal("free", i.GetProperty("item").GetProperty("cost").GetString());
        });
    }

    [Fact]
    public async Task Progress_counts_prep_and_feeds_the_resume()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();

        var bad = await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "done", earnedOn = "2027-01-01", credentialUrl = "ftp://x" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await client.PutAsJsonAsync("/api/dojo/career/items/nope/progress", new { status = "planned" })).StatusCode);

        var started = await (await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "in-progress" })).JsonAsync();
        Assert.Equal("2026-12-14", started.GetProperty("progress").GetProperty("startedOn").GetString());

        // Started today, so it cannot have been earned yesterday.
        var early = await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "earned", earnedOn = "2026-12-13" });
        Assert.Equal(HttpStatusCode.BadRequest, early.StatusCode);

        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = "x", minutes = 5 });
        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-1", status = "solved", learned = "x", minutes = 5 });
        var list = await (await client.GetAsync("/api/dojo/career/items?track=offensive")).JsonAsync();
        Assert.Equal(2, Find(list, "portswigger-bscp").GetProperty("prepCount").GetInt32());

        var earned = await (await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "earned", credentialUrl = "https://portswigger.net/cert/123" })).JsonAsync();
        Assert.Equal("2026-12-14", earned.GetProperty("progress").GetProperty("earnedOn").GetString());

        var resume = await (await client.GetAsync("/api/dojo/career/resume")).JsonAsync();
        var text = resume.GetProperty("text").GetString()!;
        Assert.StartsWith("Offensive security\n", text);
        Assert.Contains("(Dec 2026), https://portswigger.net/cert/123", text);

        // An empty link clears a wrong credential URL.
        await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "earned", credentialUrl = "" });
        Assert.DoesNotContain("https://", (await (await client.GetAsync("/api/dojo/career/resume")).JsonAsync()).GetProperty("text").GetString());

        // Back to planned clears the earned date, so it leaves the résumé.
        await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "planned" });
        Assert.Equal("", (await (await client.GetAsync("/api/dojo/career/resume")).JsonAsync()).GetProperty("text").GetString());
    }

    [Fact]
    public async Task Progress_can_be_reset_to_open_via_delete_or_put()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();

        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync("/api/dojo/career/items/nope/progress")).StatusCode);

        await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "solved", learned = "x", minutes = 5 });
        await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "in-progress" });

        var deleted = await client.DeleteAsync("/api/dojo/career/items/portswigger-bscp/progress");
        Assert.Equal(HttpStatusCode.OK, deleted.StatusCode);
        var deletedView = await deleted.JsonAsync();
        Assert.Equal(JsonValueKind.Null, deletedView.GetProperty("progress").ValueKind);
        Assert.Equal(0, deletedView.GetProperty("prepCount").GetInt32());

        var afterDelete = await (await client.GetAsync("/api/dojo/career/items?track=offensive")).JsonAsync();
        Assert.Equal(JsonValueKind.Null, Find(afterDelete, "portswigger-bscp").GetProperty("progress").ValueKind);

        await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "earned", credentialUrl = "https://portswigger.net/cert/123" });
        var reopened = await (await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "open" })).JsonAsync();
        Assert.Equal(JsonValueKind.Null, reopened.GetProperty("progress").ValueKind);
        Assert.Equal(0, reopened.GetProperty("prepCount").GetInt32());

        var afterPut = await (await client.GetAsync("/api/dojo/career/items?track=offensive")).JsonAsync();
        Assert.Equal(JsonValueKind.Null, Find(afterPut, "portswigger-bscp").GetProperty("progress").ValueKind);
        Assert.Equal("", (await (await client.GetAsync("/api/dojo/career/resume")).JsonAsync()).GetProperty("text").GetString());
    }

    [Fact]
    public async Task User_items_can_be_added_and_edited_but_seed_items_cannot()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        var bad = await client.PostJsonAsync("/api/dojo/career/items", new { kind = "diploma", dojo = new[] { "crypto" } }, HttpStatusCode.BadRequest);
        foreach (var field in new[] { "title", "kind", "track", "level", "cost", "credential", "provider", "url", "why", "dojo" })
        {
            Assert.True(bad.GetProperty("errors").TryGetProperty(field, out _), field);
        }

        var item = await client.PostJsonAsync("/api/dojo/career/items", Item());
        Assert.Equal("user-my-cert", item.GetProperty("id").GetString());
        Assert.Equal("user", item.GetProperty("source").GetString());

        var edited = await client.PutAsJsonAsync("/api/dojo/career/items/user-my-cert", Item(title: "My agent cert"));
        Assert.Equal("My agent cert", (await edited.JsonAsync()).GetProperty("title").GetString());
        Assert.Equal(HttpStatusCode.Conflict, (await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp", Item())).StatusCode);
    }
}
