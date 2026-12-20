using System.Net;
using System.Net.Http.Json;

namespace Noxyn.Api.Tests;

public class SizeCapTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object NoteBody(string title = "n", string body = "", string[]? tags = null)
        => new { courseCode = "CMSC 141", title, body, tags = tags ?? [] };

    private static object Slot(string room)
        => new { courseCode = "CMSC 141", dayOfWeek = 1, startTime = "09:00", endTime = "10:00", room, kind = "lecture" };

    private async Task AssertFieldError(string url, object body, string field)
    {
        var response = await _client.PostAsJsonAsync(url, body);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _));
    }

    [Fact]
    public async Task Note_body_is_capped_at_200000()
    {
        await _client.PostJsonAsync("/api/notes", NoteBody(body: new string('x', 200_000)));
        await AssertFieldError("/api/notes", NoteBody(body: new string('x', 200_001)), "body");
    }

    [Fact]
    public async Task Tags_are_trimmed_deduplicated_and_capped()
    {
        var note = await _client.PostJsonAsync("/api/notes", NoteBody("  padded  ", tags: [" Exam ", "exam", "  ", "proof"]));
        Assert.Equal("padded", note.GetProperty("title").GetString());
        Assert.Equal(["Exam", "proof"], note.GetProperty("tags").EnumerateArray().Select(t => t.GetString()));

        await _client.PostJsonAsync("/api/notes", NoteBody(tags: [.. Enumerable.Range(0, 20).Select(i => $"t{i}")]));
        await AssertFieldError("/api/notes", NoteBody(tags: [.. Enumerable.Range(0, 21).Select(i => $"t{i}")]), "tags");
        await _client.PostJsonAsync("/api/notes", NoteBody(tags: [new string('a', 40)]));
        await AssertFieldError("/api/notes", NoteBody(tags: [new string('a', 41)]), "tags");
    }

    [Fact]
    public async Task Task_details_are_capped_at_5000()
    {
        await _client.PostJsonAsync("/api/tasks", new { title = "t", details = new string('x', 5_000), type = "other", priority = "low" });
        await AssertFieldError("/api/tasks", new { title = "t", details = new string('x', 5_001), type = "other", priority = "low" }, "details");
    }

    [Fact]
    public async Task Room_is_trimmed_and_capped_at_60()
    {
        var slot = await _client.PostJsonAsync("/api/schedule", Slot(" " + new string('r', 60) + " "));
        Assert.Equal(60, slot.GetProperty("room").GetString()!.Length);
        await AssertFieldError("/api/schedule", Slot(new string('r', 61)), "room");
    }
}
