using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class TaskTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Input(string title, string? courseCode = null, string? dueAt = null, string type = "assignment", string priority = "normal")
        => new { title, details = (string?)null, courseCode, type, priority, dueAt };

    [Fact]
    public async Task Post_creates_a_task_with_server_set_timestamps()
    {
        var task = await _client.PostJsonAsync("/api/tasks", new { title = "Read chapter 3", details = "pp. 40-62", courseCode = "ARTS 1", type = "reading", priority = "high" });

        Assert.True(task.GetProperty("id").GetInt32() > 0);
        Assert.Equal("Read chapter 3", task.GetProperty("title").GetString());
        Assert.Equal("pp. 40-62", task.GetProperty("details").GetString());
        Assert.Equal("ARTS 1", task.GetProperty("courseCode").GetString());
        Assert.Equal("reading", task.GetProperty("type").GetString());
        Assert.Equal("high", task.GetProperty("priority").GetString());
        Assert.Equal(JsonValueKind.Null, task.GetProperty("dueAt").ValueKind);
        Assert.Equal(JsonValueKind.Null, task.GetProperty("completedAt").ValueKind);
        Assert.EndsWith("Z", task.GetProperty("createdAt").GetString());
        Assert.EndsWith("Z", task.GetProperty("updatedAt").GetString());
    }

    [Fact]
    public async Task Deadline_at_2359_Manila_is_stored_and_returned_as_1559_UTC()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("Lab report", "CMSC 127", "2026-03-10T23:59:00+08:00"));
        Assert.Equal("2026-03-10T15:59:00Z", created.GetProperty("dueAt").GetString());

        var id = created.GetProperty("id").GetInt32();
        var all = await _client.GetFromJsonAsync<JsonElement>("/api/tasks?courseCode=CMSC%20127");
        var fetched = all.EnumerateArray().Single(t => t.GetProperty("id").GetInt32() == id);
        Assert.Equal("2026-03-10T15:59:00Z", fetched.GetProperty("dueAt").GetString());
    }

    [Fact]
    public async Task Get_sorts_by_due_date_with_nulls_last()
    {
        await _client.PostJsonAsync("/api/tasks", Input("no date", "MATH 10"));
        await _client.PostJsonAsync("/api/tasks", Input("later", "MATH 10", "2026-05-02T10:00:00Z"));
        await _client.PostJsonAsync("/api/tasks", Input("sooner", "MATH 10", "2026-05-01T10:00:00Z"));

        var all = await _client.GetFromJsonAsync<JsonElement>("/api/tasks?courseCode=MATH%2010");
        Assert.Equal(["sooner", "later", "no date"], all.EnumerateArray().Select(t => t.GetProperty("title").GetString()));
    }

    [Fact]
    public async Task Get_filters_by_status_and_date_range()
    {
        var open = await _client.PostJsonAsync("/api/tasks", Input("open one", "CMSC 106", "2026-06-10T00:00:00Z"));
        var done = await _client.PostJsonAsync("/api/tasks", Input("done one", "CMSC 106", "2026-06-20T00:00:00Z"));
        await _client.PatchAsJsonAsync($"/api/tasks/{done.GetProperty("id").GetInt32()}/complete", new { completed = true });

        async Task<List<string?>> Titles(string query)
        {
            var json = await _client.GetFromJsonAsync<JsonElement>($"/api/tasks?courseCode=CMSC%20106{query}");
            return json.EnumerateArray().Select(t => t.GetProperty("title").GetString()).ToList();
        }

        Assert.Equal(["open one"], await Titles("&status=open"));
        Assert.Equal(["done one"], await Titles("&status=done"));
        Assert.Equal(["open one", "done one"], await Titles("&status=all"));
        Assert.Equal(["open one", "done one"], await Titles(""));
        Assert.Equal(["done one"], await Titles("&from=2026-06-15T00:00:00Z"));
        Assert.Equal(["open one"], await Titles("&to=2026-06-15T00:00:00Z"));
        Assert.NotEqual(0, open.GetProperty("id").GetInt32());
    }

    [Fact]
    public async Task Get_with_unknown_status_is_a_400()
    {
        var response = await _client.GetAsync("/api/tasks?status=bogus");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Put_updates_the_task_and_bumps_updatedAt()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("draft", "CMSC 133"));
        var id = created.GetProperty("id").GetInt32();

        var response = await _client.PutAsJsonAsync($"/api/tasks/{id}", Input("final", "CMSC 141", "2026-07-01T04:00:00Z", "exam", "high"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await response.JsonAsync();

        Assert.Equal(id, updated.GetProperty("id").GetInt32());
        Assert.Equal("final", updated.GetProperty("title").GetString());
        Assert.Equal("CMSC 141", updated.GetProperty("courseCode").GetString());
        Assert.Equal("exam", updated.GetProperty("type").GetString());
        Assert.Equal(created.GetProperty("createdAt").GetString(), updated.GetProperty("createdAt").GetString());
        Assert.True(DateTime.Parse(updated.GetProperty("updatedAt").GetString()!) >= DateTime.Parse(created.GetProperty("updatedAt").GetString()!));
    }

    [Fact]
    public async Task Put_unknown_id_is_404()
    {
        var response = await _client.PutAsJsonAsync("/api/tasks/99999", Input("x"));
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Put_invalid_input_is_400()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("valid"));
        var response = await _client.PutAsJsonAsync($"/api/tasks/{created.GetProperty("id").GetInt32()}", Input(""));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Complete_sets_and_clears_completedAt()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("finish me"));
        var id = created.GetProperty("id").GetInt32();

        var done = await (await _client.PatchAsJsonAsync($"/api/tasks/{id}/complete", new { completed = true })).JsonAsync();
        Assert.EndsWith("Z", done.GetProperty("completedAt").GetString());

        var undone = await (await _client.PatchAsJsonAsync($"/api/tasks/{id}/complete", new { completed = false })).JsonAsync();
        Assert.Equal(JsonValueKind.Null, undone.GetProperty("completedAt").ValueKind);
    }

    [Fact]
    public async Task Complete_unknown_id_is_404()
    {
        var response = await _client.PatchAsJsonAsync("/api/tasks/99999/complete", new { completed = true });
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }

    [Fact]
    public async Task Delete_removes_the_task_then_404s()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("temp"));
        var id = created.GetProperty("id").GetInt32();

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/tasks/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"/api/tasks/{id}")).StatusCode);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task Post_blank_title_is_400_with_validation_problem(string title)
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Input(title));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.JsonAsync();
        Assert.True(problem.GetProperty("errors").TryGetProperty("title", out _));
    }

    [Fact]
    public async Task Post_title_over_200_chars_is_400()
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Input(new string('a', 201)));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var ok = await _client.PostAsJsonAsync("/api/tasks", Input(new string('a', 200)));
        Assert.Equal(HttpStatusCode.Created, ok.StatusCode);
    }

    [Fact]
    public async Task Post_unknown_course_code_is_400()
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Input("x", "NOPE 1"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.JsonAsync();
        Assert.True(problem.GetProperty("errors").TryGetProperty("courseCode", out _));
    }

    [Fact]
    public async Task Post_unknown_type_is_400()
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Input("x", type: "homework"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("type")]
    [InlineData("priority")]
    public async Task Post_missing_required_enum_is_400_keyed_by_field(string missing)
    {
        var body = new Dictionary<string, object?> { ["title"] = "x", ["type"] = "other", ["priority"] = "low" };
        body.Remove(missing);
        var response = await _client.PostAsJsonAsync("/api/tasks", body);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(missing, out _));
    }

    [Theory]
    [InlineData("2026-03-10T23:59:00")]
    [InlineData("2026-03-10")]
    public async Task Post_dueAt_without_an_offset_is_400_keyed_by_dueAt(string dueAt)
    {
        var response = await _client.PostAsJsonAsync("/api/tasks", Input("no offset", dueAt: dueAt));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("dueAt", out _));
    }

    [Fact]
    public async Task Put_dueAt_without_an_offset_is_400()
    {
        var created = await _client.PostJsonAsync("/api/tasks", Input("has offset", dueAt: "2026-03-10T10:00:00Z"));
        var response = await _client.PutAsJsonAsync($"/api/tasks/{created.GetProperty("id").GetInt32()}", Input("has offset", dueAt: "2026-03-11T10:00:00"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("dueAt", out _));
    }

    [Theory]
    [InlineData("""{ "title": "x", "type": "homework", "priority": "low" }""", "type")]
    [InlineData("""{ "title": "x", "type": "other", "priority": "urgent" }""", "priority")]
    [InlineData("""{ "title": 5, "type": "other", "priority": "low" }""", "title")]
    [InlineData("not json", "body")]
    public async Task Unreadable_json_is_a_validation_problem_keyed_by_field(string json, string field)
    {
        var response = await _client.PostAsync("/api/tasks", new StringContent(json, System.Text.Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _));
    }
}
