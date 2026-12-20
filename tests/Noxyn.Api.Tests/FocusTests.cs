using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Tests;

public class FocusStatsTests
{
    private static FocusSession S(string? course, string start, int minutes)
    {
        var s = DateTime.Parse(start, null, System.Globalization.DateTimeStyles.AdjustToUniversal | System.Globalization.DateTimeStyles.AssumeUniversal);
        return new FocusSession { CourseCode = course, StartedAt = s, EndedAt = s.AddMinutes(minutes), PlannedMinutes = minutes };
    }

    [Fact]
    public void Sums_minutes_per_course_sorted_by_minutes_then_code()
    {
        var stats = FocusStats.Compute([S("CMSC 141", "2026-12-07T01:00:00Z", 25), S("MATH 10", "2026-12-07T03:00:00Z", 50), S("CMSC 141", "2026-12-08T01:00:00Z", 25), S(null, "2026-12-08T05:00:00Z", 10)]);
        Assert.Equal(110, stats.TotalMinutes);
        Assert.Equal([("CMSC 141", 50), ("MATH 10", 50), (null, 10)], stats.ByCourse.Select(c => (c.CourseCode, c.Minutes)));
    }

    [Fact]
    public void Groups_days_by_the_Manila_date_of_the_start()
    {
        // 2026-12-07 16:30Z is 2026-12-08 00:30 in Manila; 15:59Z is still the 7th.
        var stats = FocusStats.Compute([S("ARTS 1", "2026-12-07T15:59:00Z", 20), S("ARTS 1", "2026-12-07T16:30:00Z", 30)]);
        Assert.Equal([("2026-12-07", 20), ("2026-12-08", 30)], stats.ByDay.Select(d => (d.Date, d.Minutes)));
    }

    [Fact]
    public void Empty_input_gives_zeroes()
    {
        var stats = FocusStats.Compute([]);
        Assert.Equal(0, stats.TotalMinutes);
        Assert.Empty(stats.ByCourse);
        Assert.Empty(stats.ByDay);
    }
}

public class FocusTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Body(string? course = "CMSC 141", int? taskId = null, string start = "2026-12-09T01:00:00Z", string end = "2026-12-09T01:25:00Z", int planned = 25, bool completed = true)
        => new { courseCode = course, taskId, startedAt = start, endedAt = end, plannedMinutes = planned, completed };

    [Fact]
    public async Task Post_creates_a_session()
    {
        var s = await _client.PostJsonAsync("/api/focus", Body());
        Assert.True(s.GetProperty("id").GetInt32() > 0);
        Assert.Equal("CMSC 141", s.GetProperty("courseCode").GetString());
        Assert.Equal(25, s.GetProperty("plannedMinutes").GetInt32());
        Assert.True(s.GetProperty("completed").GetBoolean());
    }

    [Fact]
    public async Task Post_allows_a_session_without_course_or_task()
    {
        var s = await _client.PostJsonAsync("/api/focus", Body(course: null));
        Assert.Equal(JsonValueKind.Null, s.GetProperty("courseCode").ValueKind);
    }

    [Fact]
    public async Task Post_rejects_end_not_after_start()
    {
        var r = await _client.PostAsJsonAsync("/api/focus", Body(end: "2026-12-09T01:00:00Z"));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        Assert.True((await r.JsonAsync()).GetProperty("errors").TryGetProperty("endedAt", out _));
    }

    [Fact]
    public async Task Post_rejects_unknown_course_and_task_and_bad_planned()
    {
        var r = await _client.PostAsJsonAsync("/api/focus", Body(course: "NOPE 1", taskId: 9999, planned: 0));
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        var errors = (await r.JsonAsync()).GetProperty("errors");
        Assert.True(errors.TryGetProperty("courseCode", out _));
        Assert.True(errors.TryGetProperty("taskId", out _));
        Assert.True(errors.TryGetProperty("plannedMinutes", out _));
    }

    [Fact]
    public async Task Post_accepts_an_existing_task()
    {
        var task = await _client.PostJsonAsync("/api/tasks", new { title = "study", type = "other", priority = "low" });
        var s = await _client.PostJsonAsync("/api/focus", Body(taskId: task.GetProperty("id").GetInt32()));
        Assert.Equal(task.GetProperty("id").GetInt32(), s.GetProperty("taskId").GetInt32());
    }

    [Fact]
    public async Task Get_filters_by_start_and_stats_aggregate()
    {
        await _client.PostJsonAsync("/api/focus", Body("PE 2", null, "2030-01-02T01:00:00Z", "2030-01-02T01:30:00Z", 30));
        await _client.PostJsonAsync("/api/focus", Body("PE 2", null, "2030-01-03T01:00:00Z", "2030-01-03T01:20:00Z", 25, false));
        await _client.PostJsonAsync("/api/focus", Body("ARTS 1", null, "2030-02-01T01:00:00Z", "2030-02-01T01:25:00Z"));

        var list = await _client.GetFromJsonAsync<JsonElement>("/api/focus?from=2030-01-01T00:00:00Z&to=2030-01-31T00:00:00Z");
        Assert.Equal(2, list.GetArrayLength());

        var stats = await _client.GetFromJsonAsync<JsonElement>("/api/focus/stats?from=2030-01-01T00:00:00Z&to=2030-01-31T00:00:00Z");
        Assert.Equal(50, stats.GetProperty("totalMinutes").GetInt32());
        Assert.Equal(50, stats.GetProperty("byCourse")[0].GetProperty("minutes").GetInt32());
        Assert.Equal("2030-01-02", stats.GetProperty("byDay")[0].GetProperty("date").GetString());
    }

    [Fact]
    public async Task Post_rejects_times_without_an_offset()
    {
        var problem = await _client.PostJsonAsync("/api/focus", Body(start: "2026-12-09T14:00:00", end: "2026-12-09T14:25:00"), HttpStatusCode.BadRequest);
        Assert.Equal("Start time must include a UTC offset, e.g. 2026-03-10T14:00:00+08:00.", problem.GetProperty("errors").GetProperty("startedAt")[0].GetString());
        Assert.True(problem.GetProperty("errors").TryGetProperty("endedAt", out _));
    }

    [Fact]
    public async Task Get_rejects_a_range_without_an_offset()
    {
        var r = await _client.GetAsync("/api/focus/stats?from=2026-12-09&to=2026-12-10T00:00:00%2B08:00");
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
        var problem = await r.Content.ReadFromJsonAsync<JsonElement>();
        Assert.True(problem.GetProperty("errors").TryGetProperty("from", out _));
        Assert.False(problem.GetProperty("errors").TryGetProperty("to", out _));
    }

    [Fact]
    public async Task Get_rejects_a_bad_date()
    {
        var r = await _client.GetAsync("/api/focus/stats?from=banana");
        Assert.Equal(HttpStatusCode.BadRequest, r.StatusCode);
    }

    [Fact]
    public async Task Export_includes_sessions()
    {
        await _client.PostJsonAsync("/api/focus", Body("MATH 10"));
        var export = await (await _client.GetAsync("/api/export")).JsonAsync();
        Assert.Contains(export.GetProperty("focus").EnumerateArray(), f => f.GetProperty("courseCode").GetString() == "MATH 10");
    }
}
