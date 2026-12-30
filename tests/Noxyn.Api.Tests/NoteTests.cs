using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Tests;

public class NoteTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Input(string courseCode = "CMSC 141", string title = "DFA basics", string body = "A **DFA** has states.", string[]? tags = null)
        => new { courseCode, title, body, tags = tags ?? [] };

    [Fact]
    public async Task Post_creates_a_note_and_get_by_id_returns_the_body()
    {
        var created = await _client.PostJsonAsync("/api/notes", Input("CMSC 141", "Pumping lemma", "# Lemma\n\nFor $L$ regular...", ["regular", "proof"]));
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal("Pumping lemma", created.GetProperty("title").GetString());
        Assert.Equal(["regular", "proof"], created.GetProperty("tags").EnumerateArray().Select(t => t.GetString()));
        Assert.EndsWith("Z", created.GetProperty("createdAt").GetString());
        Assert.EndsWith("Z", created.GetProperty("updatedAt").GetString());

        var note = await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{id}");
        Assert.Equal("# Lemma\n\nFor $L$ regular...", note.GetProperty("body").GetString());
        Assert.Equal("CMSC 141", note.GetProperty("courseCode").GetString());
        Assert.Equal(["regular", "proof"], note.GetProperty("tags").EnumerateArray().Select(t => t.GetString()));
    }

    [Fact]
    public async Task Get_unknown_id_is_404()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/notes/99999")).StatusCode);
    }

    [Fact]
    public async Task List_returns_summaries_with_excerpt_and_no_body_sorted_by_updatedAt_desc()
    {
        var first = await _client.PostJsonAsync("/api/notes", Input("ARTS 1", "first", "one"));
        await Task.Delay(20);
        await _client.PostJsonAsync("/api/notes", Input("ARTS 1", "second", "two"));
        await Task.Delay(20);
        await _client.PutAsJsonAsync($"/api/notes/{first.GetProperty("id").GetInt32()}", Input("ARTS 1", "first", "one edited"));

        var list = await _client.GetFromJsonAsync<JsonElement>("/api/notes?courseCode=ARTS%201");
        var items = list.EnumerateArray().ToList();
        Assert.Equal(["first", "second"], items.Select(n => n.GetProperty("title").GetString()));
        Assert.False(items[0].TryGetProperty("body", out _));
        Assert.Equal("one edited", items[0].GetProperty("excerpt").GetString());
    }

    [Fact]
    public async Task Excerpt_is_plain_text_and_at_most_160_chars()
    {
        var body = "# Heading\n\n**Bold** and `code` and [a link](http://example.com) " + new string('x', 400);
        var created = await _client.PostJsonAsync("/api/notes", Input("MATH 10", "long", body));
        var id = created.GetProperty("id").GetInt32();

        var list = await _client.GetFromJsonAsync<JsonElement>("/api/notes?courseCode=MATH%2010");
        var excerpt = list.EnumerateArray().Single(n => n.GetProperty("id").GetInt32() == id).GetProperty("excerpt").GetString()!;
        Assert.True(excerpt.Length <= 160);
        Assert.StartsWith("Heading Bold and code and a link xxx", excerpt);
        Assert.DoesNotContain('#', excerpt);
        Assert.DoesNotContain('*', excerpt);
        Assert.DoesNotContain('`', excerpt);
        Assert.DoesNotContain("http", excerpt);
    }

    [Fact]
    public async Task Search_matches_title_and_body_case_insensitively()
    {
        await _client.PostJsonAsync("/api/notes", Input("CMSC 133", "Two's Complement", "invert and add one"));
        await _client.PostJsonAsync("/api/notes", Input("CMSC 133", "Registers", "The Program COUNTER holds the next address"));
        await _client.PostJsonAsync("/api/notes", Input("CMSC 133", "Unrelated", "nothing here"));

        async Task<List<string?>> Titles(string q)
        {
            var json = await _client.GetFromJsonAsync<JsonElement>($"/api/notes?courseCode=CMSC%20133&q={Uri.EscapeDataString(q)}");
            return json.EnumerateArray().Select(n => n.GetProperty("title").GetString()).ToList();
        }

        Assert.Equal(["Two's Complement"], await Titles("COMPLEMENT"));
        Assert.Equal(["Registers"], await Titles("program counter"));
        Assert.Equal(3, (await Titles("")).Count);
        Assert.Empty(await Titles("zzz"));
    }

    [Fact]
    public async Task Search_treats_percent_literally()
    {
        await _client.PostJsonAsync("/api/notes", Input("CMSC 106", "Stats", "95% confidence"));
        await _client.PostJsonAsync("/api/notes", Input("CMSC 106", "Other", "no symbol"));
        var json = await _client.GetFromJsonAsync<JsonElement>("/api/notes?courseCode=CMSC%20106&q=%25");
        Assert.Equal(["Stats"], json.EnumerateArray().Select(n => n.GetProperty("title").GetString()));
    }

    [Fact]
    public async Task Put_updates_and_404s_for_unknown_id()
    {
        var created = await _client.PostJsonAsync("/api/notes", Input("CMSC 127", "old", "old body"));
        var id = created.GetProperty("id").GetInt32();

        var response = await _client.PutAsJsonAsync($"/api/notes/{id}", Input("CMSC 127", "new", "new body", ["sql"]));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await response.JsonAsync();
        Assert.Equal("new", updated.GetProperty("title").GetString());
        Assert.Equal("new body", updated.GetProperty("body").GetString());
        Assert.Equal(created.GetProperty("createdAt").GetString(), updated.GetProperty("createdAt").GetString());

        Assert.Equal(HttpStatusCode.NotFound, (await _client.PutAsJsonAsync("/api/notes/99999", Input())).StatusCode);
    }

    [Fact]
    public async Task Delete_removes_and_404s_for_unknown_id()
    {
        var created = await _client.PostJsonAsync("/api/notes", Input());
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/notes/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/notes/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"/api/notes/{id}")).StatusCode);
    }

    [Fact]
    public async Task Invalid_title_is_400()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/notes", Input(title: ""))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/notes", Input(title: new string('t', 201)))).StatusCode);
    }

    [Fact]
    public async Task Unknown_or_missing_course_code_is_400()
    {
        var unknown = await _client.PostAsJsonAsync("/api/notes", Input("NOPE 1"));
        Assert.Equal(HttpStatusCode.BadRequest, unknown.StatusCode);
        Assert.True((await unknown.JsonAsync()).GetProperty("errors").TryGetProperty("courseCode", out _));

        var missing = await _client.PostAsJsonAsync("/api/notes", new { title = "x", body = "y", tags = Array.Empty<string>() });
        Assert.Equal(HttpStatusCode.BadRequest, missing.StatusCode);
    }

    [Theory]
    [InlineData("Before\n```python\nprint('hi')\n```\nAfter", "Before After")]
    [InlineData("Before\n~~~\ncode # here\n~~~\nAfter", "Before After")]
    [InlineData("Intro\n```mermaid\ngraph TD; A-->B\n```\nEnd", "Intro End")]
    [InlineData("Intro\n```js\nunclosed fence", "Intro")]
    [InlineData("Start\n$$\n\\sum_{i=1}^{n} i\n$$\nEnd", "Start End")]
    [InlineData("Let $\\varphi$ be total", "Let φ be total")]
    [InlineData("Let $x \\in S$ hold", "Let x S hold")]
    [InlineData("It costs $5 and $10 total", "It costs $5 and $10 total")]
    [InlineData("The answer is ||42|| and ||ok||", "The answer is 42 and ok")]
    public void MakeExcerpt_produces_readable_plain_text(string body, string expected)
    {
        Assert.Equal(expected, NoteEndpoints.MakeExcerpt(body));
    }

    [Fact]
    public void MakeExcerpt_never_splits_a_surrogate_pair()
    {
        var excerpt = NoteEndpoints.MakeExcerpt(new string('x', 159) + "😀 tail");
        Assert.Equal(new string('x', 159), excerpt);
        Assert.All(excerpt, c => Assert.False(char.IsSurrogate(c)));
    }

    [Fact]
    public async Task Search_ignores_case_for_non_ascii_text()
    {
        await _client.PostJsonAsync("/api/notes", Input("ARTS 1", "PEÑAFRANCIA", "ÉTUDE and Σ"));
        foreach (var q in new[] { "peñafrancia", "étude", "σ" })
        {
            var json = await _client.GetFromJsonAsync<JsonElement>($"/api/notes?courseCode=ARTS%201&q={Uri.EscapeDataString(q)}");
            Assert.Contains(json.EnumerateArray(), n => n.GetProperty("title").GetString() == "PEÑAFRANCIA");
        }
    }

    [Fact]
    public async Task List_and_backlinks_include_parsed_card_count_ignoring_fenced_blocks()
    {
        var target = await _client.PostJsonAsync("/api/notes", Input("PE 2", "Warmup Target", "No cards here."));
        var targetId = target.GetProperty("id").GetInt32();

        var bodyWithCards = """
            See [[Warmup Target]] for context.

            Q: First card question
            A: First card answer

            ```markdown
            Q: Ignored inside backtick fence
            A: Should not count
            ```

            ~~~
            Q: Ignored inside tilde fence
            A: Should also not count
            ~~~

            Q: Second card question
            A: Second card answer

            Q: Unpaired question without answer
            """;
        var source = await _client.PostJsonAsync("/api/notes", Input("PE 2", "Stretching", bodyWithCards));
        var sourceId = source.GetProperty("id").GetInt32();

        var list = await _client.GetFromJsonAsync<JsonElement>("/api/notes?courseCode=PE%202");
        var listTarget = list.EnumerateArray().Single(n => n.GetProperty("id").GetInt32() == targetId);
        var listSource = list.EnumerateArray().Single(n => n.GetProperty("id").GetInt32() == sourceId);
        Assert.Equal(0, listTarget.GetProperty("cardCount").GetInt32());
        Assert.Equal(2, listSource.GetProperty("cardCount").GetInt32());

        var backlinks = await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{targetId}/backlinks");
        var backlinkSource = backlinks.EnumerateArray().Single(n => n.GetProperty("id").GetInt32() == sourceId);
        Assert.Equal(2, backlinkSource.GetProperty("cardCount").GetInt32());
    }
}
