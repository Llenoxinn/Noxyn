using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class TaskSeriesTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    // 2026-03-06 is a Friday; the Fridays up to 2026-03-27 are the 6th, 13th, 20th and 27th.
    private static object Series(
        string title,
        int[]? days = null,
        string? time = "23:59",
        string? startDate = "2026-03-06",
        string? endDate = "2026-03-27",
        string? courseCode = "CMSC 127",
        string[]? excludeDates = null)
        => new { title, details = (string?)null, courseCode, type = "assignment", priority = "normal", days = days ?? [5], time, startDate, endDate, excludeDates };

    private static object Edit(string title, string? dueAt, string courseCode = "CMSC 127")
        => new { title, details = (string?)null, courseCode, type = "assignment", priority = "normal", dueAt };

    private async Task<JsonElement[]> CreateSeries(object input)
    {
        var created = await _client.PostJsonAsync("/api/tasks/series", input);
        return [.. created.EnumerateArray()];
    }

    private async Task<JsonElement> Get(int id)
    {
        var all = await _client.GetFromJsonAsync<JsonElement>("/api/tasks");
        return all.EnumerateArray().Single(t => t.GetProperty("id").GetInt32() == id);
    }

    private static int Id(JsonElement task) => task.GetProperty("id").GetInt32();

    private static string? Due(JsonElement task) => task.GetProperty("dueAt").GetString();

    [Fact]
    public async Task Creates_one_task_per_chosen_weekday_at_the_same_Manila_time()
    {
        var tasks = await CreateSeries(Series("Weekly quiz", days: [1, 5], startDate: "2026-03-02", endDate: "2026-03-13"));

        Assert.Equal(
            ["2026-03-02T15:59:00Z", "2026-03-06T15:59:00Z", "2026-03-09T15:59:00Z", "2026-03-13T15:59:00Z"],
            tasks.Select(Due));
        var seriesId = tasks[0].GetProperty("seriesId").GetString();
        Assert.False(string.IsNullOrEmpty(seriesId));
        Assert.All(tasks, t => Assert.Equal(seriesId, t.GetProperty("seriesId").GetString()));
        Assert.All(tasks, t => Assert.Equal("Weekly quiz", t.GetProperty("title").GetString()));
        Assert.Equal(4, tasks.Select(Id).Distinct().Count());
    }

    [Fact]
    public async Task Excluded_dates_are_omitted_and_remaining_dates_keep_Manila_time()
    {
        var tasks = await CreateSeries(Series(
            "Skipped quiz",
            excludeDates: ["2026-03-13", "2026-03-27"]));

        Assert.Equal(["2026-03-06T15:59:00Z", "2026-03-20T15:59:00Z"], tasks.Select(Due));
        var seriesId = tasks[0].GetProperty("seriesId").GetString();
        Assert.False(string.IsNullOrEmpty(seriesId));
        Assert.All(tasks, t => Assert.Equal(seriesId, t.GetProperty("seriesId").GetString()));
    }

    [Fact]
    public async Task A_single_task_has_no_series()
    {
        var task = await _client.PostJsonAsync("/api/tasks", Edit("One-off", null));
        Assert.Equal(JsonValueKind.Null, task.GetProperty("seriesId").ValueKind);
    }

    [Fact]
    public async Task Completing_one_occurrence_leaves_the_others_open()
    {
        var tasks = await CreateSeries(Series("Lab report A"));
        await _client.PatchAsJsonAsync($"/api/tasks/{Id(tasks[1])}/complete", new { completed = true });

        Assert.Equal(JsonValueKind.Null, (await Get(Id(tasks[0]))).GetProperty("completedAt").ValueKind);
        Assert.NotEqual(JsonValueKind.Null, (await Get(Id(tasks[1]))).GetProperty("completedAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, (await Get(Id(tasks[2]))).GetProperty("completedAt").ValueKind);
    }

    [Theory]
    [InlineData("")]
    [InlineData("?scope=one")]
    public async Task Editing_this_one_changes_only_that_occurrence(string query)
    {
        var tasks = await CreateSeries(Series("Lab report B"));
        var response = await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[1])}{query}", Edit("Lab report B (moved)", "2026-03-14T10:00:00+08:00"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        Assert.Equal("Lab report B", (await Get(Id(tasks[0]))).GetProperty("title").GetString());
        var edited = await Get(Id(tasks[1]));
        Assert.Equal("Lab report B (moved)", edited.GetProperty("title").GetString());
        Assert.Equal("2026-03-14T02:00:00Z", Due(edited));
        Assert.Equal("Lab report B", (await Get(Id(tasks[2]))).GetProperty("title").GetString());
        Assert.Equal("2026-03-20T15:59:00Z", Due(await Get(Id(tasks[2]))));
    }

    [Fact]
    public async Task Editing_this_and_later_changes_open_later_occurrences_and_keeps_their_dates()
    {
        var tasks = await CreateSeries(Series("Lab report C"));
        await _client.PatchAsJsonAsync($"/api/tasks/{Id(tasks[3])}/complete", new { completed = true });

        var response = await _client.PutAsJsonAsync(
            $"/api/tasks/{Id(tasks[1])}?scope=later",
            Edit("Lab report C v2", "2026-03-13T17:00:00+08:00", "CMSC 141"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var first = await Get(Id(tasks[0]));
        Assert.Equal("Lab report C", first.GetProperty("title").GetString());
        Assert.Equal("2026-03-06T15:59:00Z", Due(first));

        var second = await Get(Id(tasks[1]));
        Assert.Equal("Lab report C v2", second.GetProperty("title").GetString());
        Assert.Equal("CMSC 141", second.GetProperty("courseCode").GetString());
        Assert.Equal("2026-03-13T09:00:00Z", Due(second));

        var third = await Get(Id(tasks[2]));
        Assert.Equal("Lab report C v2", third.GetProperty("title").GetString());
        Assert.Equal("CMSC 141", third.GetProperty("courseCode").GetString());
        Assert.Equal("2026-03-20T09:00:00Z", Due(third));

        var done = await Get(Id(tasks[3]));
        Assert.Equal("Lab report C", done.GetProperty("title").GetString());
        Assert.Equal("2026-03-27T15:59:00Z", Due(done));
    }

    [Fact]
    public async Task This_and_later_keeps_each_later_occurrence_on_its_own_Manila_date_near_midnight()
    {
        var tasks = await CreateSeries(Series("Midnight check", time: "09:00"));

        // 00:30 Manila is the previous day in UTC; each later Friday must stay a Friday in Manila.
        await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[0])}?scope=later", Edit("Midnight check", "2026-03-06T00:30:00+08:00"));

        Assert.Equal("2026-03-05T16:30:00Z", Due(await Get(Id(tasks[0]))));
        Assert.Equal("2026-03-12T16:30:00Z", Due(await Get(Id(tasks[1]))));
        Assert.Equal("2026-03-26T16:30:00Z", Due(await Get(Id(tasks[3]))));
    }

    [Fact]
    public async Task This_and_later_is_rejected_for_a_task_outside_a_series()
    {
        var task = await _client.PostJsonAsync("/api/tasks", Edit("Solo", "2026-03-06T10:00:00+08:00"));
        var response = await _client.PutAsJsonAsync($"/api/tasks/{Id(task)}?scope=later", Edit("Solo", "2026-03-06T10:00:00+08:00"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("scope", out _));
    }

    [Fact]
    public async Task This_and_later_needs_a_due_date()
    {
        var tasks = await CreateSeries(Series("Needs date"));
        var response = await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[0])}?scope=later", Edit("Needs date", null));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("dueAt", out _));
        Assert.Equal("2026-03-06T15:59:00Z", Due(await Get(Id(tasks[0]))));
    }

    [Fact]
    public async Task This_and_later_is_rejected_for_an_occurrence_whose_due_date_was_cleared()
    {
        var tasks = await CreateSeries(Series("Cleared date"));
        await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[1])}", Edit("Cleared date", null));

        var put = await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[1])}?scope=later", Edit("Cleared date v2", "2026-03-13T10:00:00+08:00"));
        Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);
        Assert.True((await put.JsonAsync()).GetProperty("errors").TryGetProperty("scope", out _));

        var delete = await _client.DeleteAsync($"/api/tasks/{Id(tasks[1])}?scope=later");
        Assert.Equal(HttpStatusCode.BadRequest, delete.StatusCode);
        Assert.Equal("Cleared date", (await Get(Id(tasks[1]))).GetProperty("title").GetString());
        Assert.Equal("Cleared date", (await Get(Id(tasks[2]))).GetProperty("title").GetString());
    }

    [Fact]
    public async Task An_unknown_scope_is_rejected()
    {
        var tasks = await CreateSeries(Series("Odd scope"));
        var put = await _client.PutAsJsonAsync($"/api/tasks/{Id(tasks[0])}?scope=all", Edit("Odd scope", "2026-03-06T10:00:00+08:00"));
        Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);
        var delete = await _client.DeleteAsync($"/api/tasks/{Id(tasks[0])}?scope=all");
        Assert.Equal(HttpStatusCode.BadRequest, delete.StatusCode);
    }

    [Fact]
    public async Task Deleting_this_and_later_removes_open_later_occurrences_and_can_be_undone()
    {
        var tasks = await CreateSeries(Series("Lab report D"));
        await _client.PatchAsJsonAsync($"/api/tasks/{Id(tasks[3])}/complete", new { completed = true });

        var response = await _client.DeleteAsync($"/api/tasks/{Id(tasks[1])}?scope=later");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var deleted = (await response.JsonAsync()).GetProperty("ids").EnumerateArray().Select(e => e.GetInt32()).ToArray();
        Assert.Equal([Id(tasks[1]), Id(tasks[2])], deleted);

        var all = await _client.GetFromJsonAsync<JsonElement>("/api/tasks");
        var left = all.EnumerateArray().Where(t => t.GetProperty("title").GetString() == "Lab report D").Select(Id).ToArray();
        Assert.Equal([Id(tasks[0]), Id(tasks[3])], left);

        foreach (var id in deleted)
        {
            Assert.Equal(HttpStatusCode.OK, (await _client.PostAsync($"/api/tasks/{id}/restore", null)).StatusCode);
        }

        var back = await _client.GetFromJsonAsync<JsonElement>("/api/tasks");
        Assert.Equal(4, back.EnumerateArray().Count(t => t.GetProperty("title").GetString() == "Lab report D"));
    }

    [Fact]
    public async Task Deleting_one_occurrence_still_returns_no_content()
    {
        var tasks = await CreateSeries(Series("Lab report E"));
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/tasks/{Id(tasks[0])}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/tasks/{Id(tasks[1])}?scope=one")).StatusCode);
        Assert.Equal("Lab report E", (await Get(Id(tasks[2]))).GetProperty("title").GetString());
    }

    public static TheoryData<object, string> InvalidSeries => new()
    {
        { Series("", days: [5]), "title" },
        { Series("No days", days: []), "days" },
        { Series("Bad day", days: [7]), "days" },
        { Series("Repeated day", days: [5, 5]), "days" },
        { Series("Bad time", time: "25:00"), "time" },
        { Series("No time", time: null), "time" },
        { Series("No start", startDate: null), "startDate" },
        { Series("Backwards", startDate: "2026-03-27", endDate: "2026-03-06"), "endDate" },
        { Series("No Friday", startDate: "2026-03-07", endDate: "2026-03-12"), "days" },
        { Series("Too many", days: [0, 1, 2, 3, 4, 5, 6], startDate: "2026-01-01", endDate: "2026-12-31"), "endDate" },
        { Series("Bad course", courseCode: "NOPE 1"), "courseCode" },
        { Series("All skipped", excludeDates: ["2026-03-06", "2026-03-13", "2026-03-20", "2026-03-27"]), "excludeDates" },
        { Series("Excluded outside the series", excludeDates: ["2026-03-07"]), "excludeDates" },
        { Series("Bad exclude text", excludeDates: ["not-a-date"]), "excludeDates" },
        { Series("Bad exclude calendar", excludeDates: ["2026-02-31"]), "excludeDates" },
    };

    [Theory]
    [MemberData(nameof(InvalidSeries))]
    public async Task Invalid_series_are_rejected_and_create_nothing(object input, string field)
    {
        var before = (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength();

        var response = await _client.PostAsJsonAsync("/api/tasks/series", input);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _), $"expected an error on '{field}'");
        Assert.Equal(before, (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).GetArrayLength());
    }

    [Fact]
    public async Task Export_and_restore_keep_the_series_link()
    {
        var tasks = await CreateSeries(Series("Kept link"));
        var seriesId = tasks[0].GetProperty("seriesId").GetString();

        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        Assert.Equal(4, export.GetProperty("tasks").EnumerateArray().Count(t => t.GetProperty("seriesId").GetString() == seriesId));

        var restore = await _client.PostAsJsonAsync("/api/restore", export);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);
        Assert.Equal(seriesId, (await Get(Id(tasks[2]))).GetProperty("seriesId").GetString());
    }
}
