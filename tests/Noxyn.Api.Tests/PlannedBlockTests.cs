using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

public class PlannedBlockTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Task_(string? plannedStartAt = null, int? estimateMinutes = null, string? dueAt = null)
        => new { title = "Block", type = "other", priority = "low", dueAt, plannedStartAt, estimateMinutes };

    [Fact]
    public async Task A_task_keeps_its_planned_block_in_utc_and_can_clear_it()
    {
        // 07:30 Manila is still the day before in UTC.
        var task = await _client.PostJsonAsync("/api/tasks", Task_("2026-03-10T07:30:00+08:00", 90));
        Assert.Equal("2026-03-09T23:30:00Z", task.GetProperty("plannedStartAt").GetString());
        Assert.Equal(90, task.GetProperty("estimateMinutes").GetInt32());

        var listed = (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).EnumerateArray()
            .Single(t => t.GetProperty("id").GetInt32() == task.GetProperty("id").GetInt32());
        Assert.Equal("2026-03-09T23:30:00Z", listed.GetProperty("plannedStartAt").GetString());

        var put = await _client.PutAsJsonAsync($"/api/tasks/{task.GetProperty("id").GetInt32()}", Task_());
        var cleared = await put.JsonAsync();
        Assert.Equal(JsonValueKind.Null, cleared.GetProperty("plannedStartAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, cleared.GetProperty("estimateMinutes").ValueKind);
    }

    [Theory]
    [InlineData(5)]
    [InlineData(600)]
    public async Task Estimates_at_the_limits_are_accepted(int minutes)
        => await _client.PostJsonAsync("/api/tasks", Task_(estimateMinutes: minutes));

    [Theory]
    [InlineData(0)]
    [InlineData(4)]
    [InlineData(7)]
    [InlineData(605)]
    [InlineData(-5)]
    public async Task Estimates_outside_5_to_600_in_steps_of_5_are_rejected(int minutes)
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Task_(estimateMinutes: minutes));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("estimateMinutes", out _));
    }

    [Fact]
    public async Task A_planned_start_without_an_offset_is_rejected()
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Task_("2026-03-10T07:30:00"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("plannedStartAt", out _));
    }

    [Fact]
    public async Task Changing_later_occurrences_keeps_each_ones_own_estimate_and_planned_start()
    {
        var made = (await _client.PostJsonAsync("/api/tasks/series", new { title = "Lab", type = "other", priority = "low", days = new[] { 1 }, time = "09:00", startDate = "2026-03-09", endDate = "2026-03-16" }))
            .EnumerateArray().ToList();
        var first = made[0].GetProperty("id").GetInt32();
        var second = made[1].GetProperty("id").GetInt32();

        // The later occurrence has its own planned start and estimate, which must survive.
        await _client.PutAsJsonAsync($"/api/tasks/{second}", Task_("2026-03-15T12:00:00Z", 60, "2026-03-16T01:00:00Z"));

        var put = await _client.PutAsJsonAsync($"/api/tasks/{first}?scope=later", Task_("2026-03-09T00:00:00Z", 30, "2026-03-09T01:00:00Z"));
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);

        var next = (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).EnumerateArray().Single(t => t.GetProperty("id").GetInt32() == second);
        Assert.Equal(60, next.GetProperty("estimateMinutes").GetInt32());
        Assert.Equal("2026-03-15T12:00:00Z", next.GetProperty("plannedStartAt").GetString());
    }

    [Fact]
    public async Task Export_and_restore_keep_the_planned_block_and_old_files_still_restore()
    {
        using var own = new ApiFactory();
        var client = own.CreateClient();
        await client.PostJsonAsync("/api/tasks", Task_("2026-03-10T02:00:00Z", 45));
        var export = await client.GetStringAsync("/api/export");

        using var target = new ApiFactory();
        var other = target.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await other.PostAsJsonAsync("/api/restore", JsonNode.Parse(export))).StatusCode);
        Assert.Equal(export, await other.GetStringAsync("/api/export"));

        var old = JsonNode.Parse(export)!;
        var row = old["tasks"]![0]!.AsObject();
        row.Remove("plannedStartAt");
        row.Remove("estimateMinutes");
        Assert.Equal(HttpStatusCode.OK, (await other.PostAsJsonAsync("/api/restore", old)).StatusCode);
        var task = (await other.GetFromJsonAsync<JsonElement>("/api/tasks"))[0];
        Assert.Equal(JsonValueKind.Null, task.GetProperty("plannedStartAt").ValueKind);
    }

    [Fact]
    public async Task A_restore_file_with_a_bad_estimate_is_rejected()
    {
        using var own = new ApiFactory();
        var client = own.CreateClient();
        await client.PostJsonAsync("/api/tasks", Task_());
        var file = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        file["tasks"]![0]!["estimateMinutes"] = 7;

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/restore/preview", file)).StatusCode);
    }
}
