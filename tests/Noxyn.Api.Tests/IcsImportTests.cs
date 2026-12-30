using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

/// <summary>Each test gets its own database, because an import looks at everything imported before.</summary>
public sealed class IcsImportTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public IcsImportTests() => _client = _factory.CreateClient();

    public void Dispose() => _factory.Dispose();

    private static string Ics(string title = "CMSC 127 lab", string due = "20260306T155900Z", string details = "Bring data")
        => $"BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:42@uvec\r\nSUMMARY:{title}\r\nDESCRIPTION:{details}\r\nDTSTART:{due}\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n";

    private async Task<JsonElement> PreviewAsync(string text)
        => (await _client.PostJsonAsync("/api/import/ics/preview", new { text }, HttpStatusCode.OK)).GetProperty("items")[0];

    private Task<JsonElement> ImportAsync(string text)
        => _client.PostJsonAsync("/api/import/ics", new { text, items = new[] { new { externalId = "42@uvec", courseCode = "CMSC 127" } } }, HttpStatusCode.OK);

    private async Task<List<JsonElement>> TasksAsync()
        => [.. (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).EnumerateArray()];

    private async Task EditAsync(JsonElement task, string title)
    {
        var response = await _client.PutAsJsonAsync($"/api/tasks/{task.GetProperty("id").GetInt32()}", new
        {
            title,
            details = task.GetProperty("details").GetString(),
            courseCode = "CMSC 127",
            type = "assignment",
            priority = "high",
            dueAt = task.GetProperty("dueAt").GetString(),
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task Preview_changes_nothing()
    {
        var item = await PreviewAsync(Ics());
        Assert.Equal("new", item.GetProperty("status").GetString());
        Assert.Equal("CMSC 127", item.GetProperty("courseCode").GetString());
        Assert.Empty(await TasksAsync());
    }

    [Fact]
    public async Task Importing_the_same_file_twice_adds_nothing()
    {
        Assert.Equal(1, (await ImportAsync(Ics())).GetProperty("created").GetInt32());
        var again = await ImportAsync(Ics());
        Assert.Equal(0, again.GetProperty("created").GetInt32());
        Assert.Equal(0, again.GetProperty("updated").GetInt32());
        Assert.Equal("unchanged", (await PreviewAsync(Ics())).GetProperty("status").GetString());

        var task = Assert.Single(await TasksAsync());
        Assert.Equal("2026-03-06T15:59:00Z", task.GetProperty("dueAt").GetString());
    }

    [Fact]
    public async Task An_edited_field_is_kept_and_the_others_are_updated()
    {
        await ImportAsync(Ics());
        await EditAsync(Assert.Single(await TasksAsync()), "My own title");

        var changed = Ics("CMSC 127 lab 1", "20260307T155900Z");
        var item = await PreviewAsync(changed);
        Assert.Equal("updated", item.GetProperty("status").GetString());
        var changes = item.GetProperty("changes").EnumerateArray().ToDictionary(c => c.GetProperty("field").GetString()!);
        Assert.True(changes["title"].GetProperty("kept").GetBoolean());
        Assert.Equal("CMSC 127 lab 1", changes["title"].GetProperty("incoming").GetString());
        Assert.False(changes["dueAt"].GetProperty("kept").GetBoolean());

        Assert.Equal(1, (await ImportAsync(changed)).GetProperty("updated").GetInt32());
        var task = Assert.Single(await TasksAsync());
        Assert.Equal("My own title", task.GetProperty("title").GetString());
        Assert.Equal("2026-03-07T15:59:00Z", task.GetProperty("dueAt").GetString());
        Assert.Equal("high", task.GetProperty("priority").GetString());

        // The edited title still differs from the file, so the preview keeps showing the file's value beside it.
        Assert.Equal("kept", (await PreviewAsync(changed)).GetProperty("status").GetString());
    }

    [Fact]
    public async Task A_value_the_owner_typed_first_does_not_block_later_updates()
    {
        await ImportAsync(Ics("First"));
        await EditAsync(Assert.Single(await TasksAsync()), "Second");
        await PreviewAsync(Ics("Second")); // the file catches up; an item that matches cannot be chosen, so there is no import

        Assert.Equal("updated", (await PreviewAsync(Ics("Third"))).GetProperty("status").GetString());
        await ImportAsync(Ics("Third"));
        Assert.Equal("Third", Assert.Single(await TasksAsync()).GetProperty("title").GetString());
    }

    [Fact]
    public async Task A_deleted_task_is_not_brought_back()
    {
        await ImportAsync(Ics());
        var id = Assert.Single(await TasksAsync()).GetProperty("id").GetInt32();
        await _client.DeleteAsync($"/api/tasks/{id}");

        Assert.Equal("removed", (await PreviewAsync(Ics())).GetProperty("status").GetString());
        Assert.Equal(0, (await ImportAsync(Ics())).GetProperty("created").GetInt32());
        Assert.Empty(await TasksAsync());
    }

    [Fact]
    public async Task Restoring_an_export_still_recognizes_imported_items()
    {
        await ImportAsync(Ics());
        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        using var other = new ApiFactory();
        var client = other.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);

        var preview = await client.PostJsonAsync("/api/import/ics/preview", new { text = Ics() }, HttpStatusCode.OK);
        Assert.Equal("unchanged", preview.GetProperty("items")[0].GetProperty("status").GetString());
    }

    [Theory]
    [InlineData("not a calendar", "42@uvec", "CMSC 127", "text")]
    [InlineData(null, "42@uvec", "NOPE 1", "courseCode")]
    public async Task Bad_input_is_a_400(string? text, string externalId, string courseCode, string field)
    {
        var response = await _client.PostAsJsonAsync("/api/import/ics", new { text = text ?? Ics(), items = new[] { new { externalId, courseCode } } });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _));
    }
}
