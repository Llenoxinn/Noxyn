using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class RestoreTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static StringContent Json(string json) => new(json, Encoding.UTF8, "application/json");

    private static async Task<string> ExportAsync(HttpClient client) => await client.GetStringAsync("/api/export");

    /// <summary>One of everything: a task, a class, a note with a review card, and a focus session on the task.</summary>
    private static async Task SeedAsync(HttpClient client)
    {
        var task = await client.PostJsonAsync("/api/tasks", new { title = "Lab report", courseCode = "CMSC 141", type = "assignment", priority = "high", dueAt = "2026-03-13T15:59:00Z" });
        await client.PostJsonAsync("/api/schedule", new { courseCode = "CMSC 141", dayOfWeek = 5, startTime = "13:00", endTime = "16:00", room = "AS 101", kind = "lab" });
        await client.PostJsonAsync("/api/notes", new { courseCode = "CMSC 141", title = "DFA", body = "Q: What is a DFA?\nA: A finite automaton", tags = new[] { "automata" } });
        await client.PostJsonAsync("/api/focus", new { courseCode = "CMSC 141", taskId = task.GetProperty("id").GetInt32(), startedAt = "2026-03-09T01:00:00Z", endedAt = "2026-03-09T01:25:00Z", plannedMinutes = 25, completed = true });
    }

    [Fact]
    public async Task Export_restore_into_an_empty_database_and_export_again_gives_the_same_data()
    {
        await SeedAsync(_client);
        var first = await ExportAsync(_client);

        using var empty = new ApiFactory();
        var target = empty.CreateClient();
        var response = await target.PostAsync("/api/restore", Json(first));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        Assert.Equal(first, await ExportAsync(target));
    }

    [Fact]
    public async Task Preview_counts_the_file_and_changes_nothing()
    {
        using var source = new ApiFactory();
        var sourceClient = source.CreateClient();
        await SeedAsync(sourceClient);
        var file = await ExportAsync(sourceClient);

        using var target = new ApiFactory();
        var targetClient = target.CreateClient();
        var before = await ExportAsync(targetClient);

        var response = await targetClient.PostAsync("/api/restore/preview", Json(file));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var counts = await response.JsonAsync();
        Assert.Equal(1, counts.GetProperty("tasks").GetInt32());
        Assert.Equal(1, counts.GetProperty("schedule").GetInt32());
        Assert.Equal(1, counts.GetProperty("notes").GetInt32());
        Assert.Equal(1, counts.GetProperty("reviewCards").GetInt32());
        Assert.Equal(1, counts.GetProperty("focus").GetInt32());

        Assert.Equal(before, await ExportAsync(targetClient));
    }

    [Fact]
    public async Task Restore_replaces_what_was_there_and_backs_up_first()
    {
        using var target = new ApiFactory();
        var client = target.CreateClient();
        await client.PostJsonAsync("/api/tasks", new { title = "old task", type = "other", priority = "low" });
        var file = """{"courses":[],"tasks":[{"id":5,"title":"new task","type":"quiz","priority":"normal","createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"}],"schedule":[],"notes":[],"reviewCards":[],"focus":[]}""";

        var response = await client.PostAsync("/api/restore", Json(file));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var body = await response.JsonAsync();
        Assert.StartsWith("noxyn-", body.GetProperty("backup").GetString());

        var tasks = await client.GetFromJsonAsync<JsonElement>("/api/tasks");
        Assert.Equal(["new task"], tasks.EnumerateArray().Select(t => t.GetProperty("title").GetString()));
        Assert.Contains(Directory.GetFiles(Path.Combine(target.DataDir, "backups")), f => f.Contains("-before-restore-"));
    }

    [Fact]
    public async Task A_focus_session_on_a_task_missing_from_the_file_keeps_the_session_without_the_link()
    {
        using var target = new ApiFactory();
        var client = target.CreateClient();
        var file = """{"courses":[],"tasks":[],"schedule":[],"notes":[],"reviewCards":[],"focus":[{"id":1,"courseCode":"MATH 10","taskId":99,"startedAt":"2026-03-09T01:00:00Z","endedAt":"2026-03-09T01:25:00Z","plannedMinutes":25,"completed":true}]}""";

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/restore", Json(file))).StatusCode);

        var export = JsonDocument.Parse(await ExportAsync(client)).RootElement;
        var focus = export.GetProperty("focus")[0];
        Assert.Equal("MATH 10", focus.GetProperty("courseCode").GetString());
        Assert.Equal(JsonValueKind.Null, focus.GetProperty("taskId").ValueKind);
    }

    [Theory]
    [InlineData("""{}""", "not a Noxyn export")]
    [InlineData("""{"courses":[],"tasks":[null],"schedule":[],"notes":[],"reviewCards":[],"focus":[]}""", "empty (null) items")]
    [InlineData("""{"courses":[],"tasks":[],"schedule":[{"id":1,"courseCode":"ARTS 1","dayOfWeek":9,"startTime":"09:00","endTime":"10:00","kind":"lecture"}],"notes":[],"reviewCards":[],"focus":[]}""", "has day 9")]
    [InlineData("""{"courses":[],"tasks":[],"schedule":[],"notes":[{"id":1,"courseCode":"CMSC 999","title":"x","body":"","tags":[],"createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"}],"reviewCards":[],"focus":[]}""", "unknown course code 'CMSC 999'")]
    [InlineData("""{"courses":[],"tasks":[{"id":1,"title":"a","type":"other","priority":"low","createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"},{"id":1,"title":"b","type":"other","priority":"low","createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"}],"schedule":[],"notes":[],"reviewCards":[],"focus":[]}""", "Task ids must be positive and unique")]
    [InlineData("""{"courses":[],"tasks":[],"schedule":[],"notes":[],"reviewCards":[{"cardKey":"k","noteId":7,"question":"q","answer":"a","box":1,"dueAt":"2026-03-01T00:00:00Z"}],"focus":[]}""", "points at note 7")]
    public async Task An_invalid_file_is_rejected_and_changes_nothing(string file, string message)
    {
        await _client.PostJsonAsync("/api/tasks", new { title = "keep me", type = "other", priority = "low" });
        var before = await ExportAsync(_client);

        foreach (var url in new[] { "/api/restore/preview", "/api/restore" })
        {
            var response = await _client.PostAsync(url, Json(file));
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            var errors = (await response.JsonAsync()).GetProperty("errors").GetProperty("file");
            Assert.Contains(errors.EnumerateArray(), e => e.GetString()!.Contains(message));
        }

        Assert.Equal(before, await ExportAsync(_client));
    }

    [Fact]
    public async Task Broken_json_is_a_400()
    {
        var response = await _client.PostAsync("/api/restore", Json("{ not json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
