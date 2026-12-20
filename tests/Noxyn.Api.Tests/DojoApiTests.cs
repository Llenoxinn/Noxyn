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
