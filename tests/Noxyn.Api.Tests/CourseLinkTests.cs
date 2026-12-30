using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

public sealed class CourseLinkTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public CourseLinkTests() => _client = _factory.CreateClient();

    public void Dispose() => _factory.Dispose();

    private static object Link(string title = "Guide", string url = "https://example.com/a", string kind = "handout", string courseCode = "CMSC 127")
        => new { courseCode, kind, title, url };

    private async Task<string[]> TitlesAsync(string query = "")
        => [.. (await _client.GetFromJsonAsync<JsonElement>("/api/links" + query)).EnumerateArray().Select(l => l.GetProperty("title").GetString()!)];

    [Fact]
    public async Task Links_are_listed_per_course_by_kind_then_title_and_can_be_changed()
    {
        await _client.PostJsonAsync("/api/links", Link("b"));
        await _client.PostJsonAsync("/api/links", Link("A"));
        var id = (await _client.PostJsonAsync("/api/links", Link("z", kind: "syllabus"))).GetProperty("id").GetInt32();
        await _client.PostJsonAsync("/api/links", Link("elsewhere", courseCode: "ARTS 1"));
        Assert.Equal(["z", "A", "b"], await TitlesAsync("?courseCode=CMSC 127"));

        Assert.Equal(HttpStatusCode.OK, (await _client.PutAsJsonAsync($"/api/links/{id}", Link("moved", courseCode: "ARTS 1"))).StatusCode);
        Assert.Equal(["A", "b"], await TitlesAsync("?courseCode=CMSC 127"));
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/links/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PutAsJsonAsync($"/api/links/{id}", Link())).StatusCode);
    }

    [Theory]
    [InlineData("javascript:alert(1)")]
    [InlineData("file:///C:/secret.txt")]
    [InlineData("example.com")]
    [InlineData("")]
    public async Task Only_web_addresses_are_accepted(string url)
    {
        var response = await _client.PostAsJsonAsync("/api/links", Link(url: url));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("url", out _));
    }

    [Fact]
    public async Task Restore_brings_links_back_leaves_them_for_an_older_file_and_refuses_unsafe_ones()
    {
        await _client.PostJsonAsync("/api/links", Link("saved"));
        var export = JsonNode.Parse(await _client.GetStringAsync("/api/export"))!.AsObject();
        await _client.PostJsonAsync("/api/links", Link("later"));
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal(["saved"], await TitlesAsync());

        export["courseLinks"]![0]!["url"] = "javascript:alert(1)";
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/restore", export)).StatusCode);

        export.Remove("courseLinks");
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal(["saved"], await TitlesAsync());
    }
}
