using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;

namespace Noxyn.Api.Tests;

/// <summary>The numbers behind the Review drawings: cards per box and per coming Manila day.</summary>
public class ReviewStatsTests
{
    // Monday 2026-12-14, 09:00 Manila (the TestClock's start).
    private static DateTime Utc(int day, int hour, int minute = 0) => new(2026, 12, day, hour, minute, 0, DateTimeKind.Utc);

    /// <summary>One note per course, one card per (box, due date) given.</summary>
    private static async Task Seed(DojoFactory f, HttpClient client, string course, params (int Box, DateTime DueAt)[] cards)
    {
        var body = string.Join("\n\n", cards.Select((_, i) => $"Q: card {i}?\nA: yes"));
        var note = await client.PostJsonAsync("/api/notes", new { courseCode = course, title = "cards", body, tags = Array.Empty<string>() });
        var id = note.GetProperty("id").GetInt32();

        using var scope = f.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
        var rows = (await db.ReviewCards.Where(c => c.NoteId == id).ToListAsync()).OrderBy(c => int.Parse(c.Question[5..^1])).ToList();
        for (var i = 0; i < cards.Length; i++)
        {
            (rows[i].Box, rows[i].DueAt) = cards[i];
        }

        await db.SaveChangesAsync();
    }

    private static async Task<(JsonElement Stats, int[] Boxes, int[] Coming)> Stats(HttpClient client, string query = "")
    {
        var stats = await client.GetFromJsonAsync<JsonElement>($"/api/review/stats{query}");
        int[] Numbers(string name) => [.. stats.GetProperty(name).EnumerateArray().Select(n => n.GetInt32())];
        return (stats, Numbers("boxes"), Numbers("coming"));
    }

    [Fact]
    public async Task Coming_counts_the_next_14_Manila_days_starting_tomorrow()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await Seed(f, client, "ARTS 1",
            (1, Utc(14, 15, 59)),  // 23:59 today in Manila: not a coming day
            (1, Utc(14, 16)),      // 00:00 tomorrow
            (1, Utc(15, 15, 59)),  // 23:59 tomorrow
            (2, Utc(28, 15, 59)),  // 23:59 on day 14
            (2, Utc(28, 16)),      // day 15
            (3, Utc(1, 0)));       // long overdue

        var (_, _, coming) = await Stats(client);

        Assert.Equal([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], coming);
    }

    [Fact]
    public async Task Every_box_is_counted_due_or_not()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await Seed(f, client, "ARTS 1", (1, Utc(1, 0)), (2, Utc(20, 0)), (3, Utc(20, 0)), (3, Utc(1, 0)), (4, Utc(30, 0)), (5, Utc(30, 0)));

        var (_, boxes, _) = await Stats(client);

        Assert.Equal([1, 1, 2, 1, 1], boxes);
    }

    [Fact]
    public async Task Course_limits_every_number()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await Seed(f, client, "ARTS 1", (1, Utc(1, 0)), (2, Utc(14, 16)));
        await Seed(f, client, "MATH 10", (3, Utc(1, 0)), (3, Utc(1, 0)), (4, Utc(15, 16)));

        var (stats, boxes, coming) = await Stats(client, "?course=MATH%2010");

        Assert.Equal(2, stats.GetProperty("total").GetInt32());
        var course = Assert.Single(stats.GetProperty("byCourse").EnumerateArray());
        Assert.Equal("MATH 10", course.GetProperty("courseCode").GetString());
        Assert.Equal(Utc(15, 16), stats.GetProperty("nextDueAt").GetDateTime().ToUniversalTime());
        Assert.Equal([0, 0, 2, 1, 0], boxes);
        Assert.Equal(1, coming.Sum());
        Assert.Equal(1, coming[1]);

        var (all, allBoxes, _) = await Stats(client);
        Assert.Equal(3, all.GetProperty("total").GetInt32());
        Assert.Equal([1, 1, 2, 1, 0], allBoxes);
    }

    [Fact]
    public async Task An_unknown_course_has_no_cards()
    {
        using var f = new DojoFactory();
        var client = f.CreateClient();
        await Seed(f, client, "ARTS 1", (1, Utc(1, 0)));

        var (stats, boxes, coming) = await Stats(client, "?course=NOPE%201");

        Assert.Equal(0, stats.GetProperty("total").GetInt32());
        Assert.Empty(stats.GetProperty("byCourse").EnumerateArray());
        Assert.Equal(JsonValueKind.Null, stats.GetProperty("nextDueAt").ValueKind);
        Assert.Equal([0, 0, 0, 0, 0], boxes);
        Assert.Equal(new int[14], coming);
    }
}
