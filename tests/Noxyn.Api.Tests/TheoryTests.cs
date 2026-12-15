using System.Net;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class TheoryTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private Task<JsonElement> Compile(string? regex, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/regex/compile", new { regex }, expected);

    private static string Error(JsonElement problem, string field)
        => problem.GetProperty("errors").GetProperty(field)[0].GetString()!;

    [Fact]
    public async Task Compile_returns_the_alphabet()
    {
        var result = await Compile("(0|1)*01");
        Assert.Equal(["0", "1"], result.GetProperty("alphabet").EnumerateArray().Select(s => s.GetString()));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public async Task Compile_rejects_a_missing_regex(string? regex)
        => Assert.Equal("Enter a regex. Use ε for the empty string.", Error(await Compile(regex, HttpStatusCode.BadRequest), "regex"));

    [Fact]
    public async Task Compile_returns_every_stage()
    {
        var result = await Compile("a");

        Assert.Equal("a", result.GetProperty("parsed").GetString());
        Assert.Equal("""{"start":0,"accept":1,"edges":[{"from":0,"symbol":"a","to":1}]}""", result.GetProperty("nfa").GetRawText());

        var minimal = result.GetProperty("minimal").EnumerateArray().ToList();
        Assert.Equal(3, minimal.Count);
        Assert.Equal("""{"members":[0],"accepting":false,"dead":false,"next":[1]}""", minimal[0].GetRawText());
        Assert.True(minimal[2].GetProperty("dead").GetBoolean());
        Assert.Equal(3, result.GetProperty("dfa").GetArrayLength());
        Assert.Equal("[[0,1,0],[0,1,2]]", result.GetProperty("rounds").GetRawText());
    }

    [Fact]
    public async Task Compile_marks_epsilon_edges_with_a_null_symbol()
    {
        var edges = (await Compile("ε")).GetProperty("nfa").GetProperty("edges");
        Assert.Equal(JsonValueKind.Null, edges[0].GetProperty("symbol").ValueKind);
    }

    [Fact]
    public async Task Compile_reports_the_position_of_a_syntax_error()
        => Assert.Equal("Position 2: This ( is never closed.", Error(await Compile("a(b", HttpStatusCode.BadRequest), "regex"));

    [Fact]
    public async Task Compile_accepts_200_characters_and_rejects_201()
    {
        await Compile(new string('a', 200));
        Assert.Equal("Use 200 characters or fewer.", Error(await Compile(new string('a', 201), HttpStatusCode.BadRequest), "regex"));
    }

    [Fact]
    public async Task Compile_rejects_a_regex_that_needs_more_than_512_states()
    {
        var regex = "(0|1)*0" + string.Concat(Enumerable.Repeat("(0|1)", 30));
        Assert.Equal("This regex needs more than 512 DFA states.", Error(await Compile(regex, HttpStatusCode.BadRequest), "regex"));
    }

    private Task<JsonElement> Compare(string? first, string? second, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/regex/compare", new { first, second }, expected);

    [Fact]
    public async Task Compare_finds_equivalent_regexes()
    {
        var result = await Compare("(a|b)*", "(a*b*)*");
        Assert.True(result.GetProperty("equivalent").GetBoolean());
        Assert.Equal(JsonValueKind.Null, result.GetProperty("counterexample").ValueKind);
        Assert.Equal(JsonValueKind.Null, result.GetProperty("acceptedBy").ValueKind);
    }

    [Theory]
    [InlineData("a*", "a+", "", "first")]
    [InlineData("a", "a|b", "b", "second")]
    public async Task Compare_returns_a_shortest_counterexample_and_who_accepts_it(string first, string second, string word, string acceptedBy)
    {
        var result = await Compare(first, second);
        Assert.False(result.GetProperty("equivalent").GetBoolean());
        Assert.Equal(word, result.GetProperty("counterexample").GetString());
        Assert.Equal(acceptedBy, result.GetProperty("acceptedBy").GetString());
    }

    [Fact]
    public async Task Compare_lists_the_visited_pairs()
    {
        var result = await Compare("a*", "a+");
        Assert.Equal(1, result.GetProperty("visitCount").GetInt32());
        Assert.Equal("""[{"word":"","first":0,"second":0,"firstAccepts":true,"secondAccepts":false}]""", result.GetProperty("visits").GetRawText());
    }

    [Fact]
    public async Task Compare_reports_errors_on_both_fields_at_once()
    {
        var problem = await Compare("a(", new string('a', 201), HttpStatusCode.BadRequest);
        Assert.StartsWith("Position 3:", Error(problem, "first"));
        Assert.Equal("Use 200 characters or fewer.", Error(problem, "second"));
    }

    [Fact]
    public async Task Compare_names_the_regex_that_needs_too_many_states()
    {
        var regex = "(0|1)*0" + string.Concat(Enumerable.Repeat("(0|1)", 30));
        var problem = await Compare("0", regex, HttpStatusCode.BadRequest);
        Assert.Equal("This regex needs more than 512 DFA states.", Error(problem, "second"));
        Assert.False(problem.GetProperty("errors").TryGetProperty("first", out _));
    }
}
