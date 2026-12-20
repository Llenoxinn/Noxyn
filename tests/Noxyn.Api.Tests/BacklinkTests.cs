using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class BacklinkTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private async Task<int> CreateAsync(string title, string body, string course = "CMSC 141")
    {
        var created = await _client.PostJsonAsync("/api/notes", new { courseCode = course, title, body, tags = Array.Empty<string>() });
        return created.GetProperty("id").GetInt32();
    }

    [Fact]
    public async Task Lists_notes_linking_to_the_title_case_insensitively_across_courses()
    {
        var target = await CreateAsync("Two's complement bl", "target");
        var a = await CreateAsync("bl A", "See [[two's COMPLEMENT bl]] for more.", "MATH 10");
        await CreateAsync("bl B", "No link, just two's complement bl.");
        await CreateAsync("bl C", "Other [[something else]].");

        var list = await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{target}/backlinks");
        var items = list.EnumerateArray().ToList();
        Assert.Single(items);
        Assert.Equal(a, items[0].GetProperty("id").GetInt32());
        Assert.Equal("bl A", items[0].GetProperty("title").GetString());
        Assert.False(items[0].TryGetProperty("body", out _));
        Assert.True(items[0].TryGetProperty("excerpt", out _));
    }

    [Fact]
    public async Task Matches_links_with_spaces_inside_the_brackets()
    {
        var target = await CreateAsync("Spaced target", "body");
        var linker = await CreateAsync("Spaced linker", "See [[  spaced TARGET ]].");
        var list = await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{target}/backlinks");
        Assert.Equal([linker], list.EnumerateArray().Select(n => n.GetProperty("id").GetInt32()));
    }

    [Fact]
    public async Task Excludes_the_note_itself()
    {
        var self = await CreateAsync("Self linker", "I mention [[Self linker]] myself.");
        var list = await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{self}/backlinks");
        Assert.Empty(list.EnumerateArray());
    }

    [Fact]
    public async Task Unknown_note_is_404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/notes/99999/backlinks")).StatusCode);
    }
}
