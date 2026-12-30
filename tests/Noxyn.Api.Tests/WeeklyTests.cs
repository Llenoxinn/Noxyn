using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace Noxyn.Api.Tests;

public sealed class WeeklyTests : IDisposable
{
    /// <summary>Sunday 8 March 2026, 20:00 in Manila: the evening the page is made for.</summary>
    private sealed class SundayEvening : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => new(2026, 3, 8, 12, 0, 0, TimeSpan.Zero);
    }

    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public WeeklyTests() => _client = _factory.WithWebHostBuilder(b => b.ConfigureServices(s => s.AddSingleton<TimeProvider>(new SundayEvening()))).CreateClient();

    public void Dispose() => _factory.Dispose();

    private async Task<int> TaskAsync(string title, string dueAt)
        => (await _client.PostJsonAsync("/api/tasks", new { title, type = "assignment", priority = "normal", dueAt })).GetProperty("id").GetInt32();

    private static string[] Titles(JsonElement list) => [.. list.EnumerateArray().Select(t => t.GetProperty("title").GetString()!)];

    [Fact]
    public async Task The_week_runs_monday_to_sunday_in_manila()
    {
        await TaskAsync("before the week", "2026-03-01T23:59:00+08:00");
        await TaskAsync("first minute", "2026-03-02T00:00:00+08:00");
        await TaskAsync("later tonight", "2026-03-08T23:59:00+08:00");
        await TaskAsync("next week", "2026-03-09T00:00:00+08:00");
        await TaskAsync("next Sunday", "2026-03-15T23:59:00+08:00");
        await TaskAsync("after next week", "2026-03-16T00:00:00+08:00");
        var done = await TaskAsync("done", "2026-03-03T12:00:00+08:00");
        await _client.PatchAsJsonAsync($"/api/tasks/{done}/complete", new { completed = true });
        await _client.PostJsonAsync("/api/schedule", new { courseCode = "CMSC 141", dayOfWeek = 1, startTime = "09:00", endTime = "10:30", kind = "lecture" });

        var week = await _client.GetFromJsonAsync<JsonElement>("/api/weekly");
        Assert.Equal("2026-03-02", week.GetProperty("weekStart").GetString());
        Assert.Equal("2026-03-08", week.GetProperty("weekEnd").GetString());
        Assert.Equal(["done"], Titles(week.GetProperty("finished")));
        Assert.Equal(["first minute"], Titles(week.GetProperty("slipped"))); // tonight's task still has time

        var days = week.GetProperty("nextWeek").EnumerateArray().ToList();
        Assert.Equal(7, days.Count);
        Assert.Equal(["next week"], Titles(days[0].GetProperty("tasks")));
        Assert.Equal(1.5, days[0].GetProperty("classHours").GetDouble());
        Assert.Equal(["next Sunday"], Titles(days[6].GetProperty("tasks")));
    }

    [Fact]
    public async Task Study_minutes_match_the_focus_stats_of_the_same_week()
    {
        foreach (var (start, end) in new[] { ("2026-03-01T23:30:00+08:00", "2026-03-02T00:10:00+08:00"), ("2026-03-02T00:00:00+08:00", "2026-03-02T00:25:00+08:00"), ("2026-03-08T23:50:00+08:00", "2026-03-09T00:40:00+08:00") })
        {
            await _client.PostJsonAsync("/api/focus", new { courseCode = "CMSC 141", startedAt = start, endedAt = end, plannedMinutes = 50, completed = true });
        }

        var study = (await _client.GetFromJsonAsync<JsonElement>("/api/weekly?date=2026-03-05")).GetProperty("study");
        var stats = await _client.GetFromJsonAsync<JsonElement>("/api/focus/stats?from=2026-03-01T16:00:00Z&to=2026-03-08T16:00:00Z");
        Assert.Equal(stats.GetRawText(), study.GetRawText());
        Assert.Equal(75, study.GetProperty("totalMinutes").GetInt32());
    }

    [Fact]
    public async Task Cards_are_counted_now_and_by_the_end_of_the_coming_week()
    {
        await _client.PostJsonAsync("/api/notes", new { courseCode = "CMSC 141", title = "n", body = "Q: now\nA: a\n\nQ: soon\nA: b\n\nQ: far\nA: c", tags = Array.Empty<string>() });
        var cards = (await _client.GetFromJsonAsync<JsonElement>("/api/review/due")).EnumerateArray().ToDictionary(c => c.GetProperty("question").GetString()!, c => c.GetProperty("cardKey").GetString());

        // One "good" is due in 2 days (next Tuesday); three are due in 8 days, the Monday after the coming week.
        foreach (var question in new[] { "soon", "far", "far", "far" })
        {
            await _client.PostJsonAsync($"/api/review/{cards[question]}", new { result = "good" }, HttpStatusCode.OK);
        }

        var week = await _client.GetFromJsonAsync<JsonElement>("/api/weekly");
        Assert.Equal(1, week.GetProperty("cardsDue").GetInt32());
        Assert.Equal(2, week.GetProperty("cardsDueByNextWeek").GetInt32());
    }

    [Theory]
    [InlineData("yesterday")]
    [InlineData("0001-01-01")]
    public async Task A_bad_date_is_a_400(string date)
        => Assert.Equal(HttpStatusCode.BadRequest, (await _client.GetAsync($"/api/weekly?date={date}")).StatusCode);
}
