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

    private Task<JsonElement> Inspect(string? value, string? from = null, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/float/inspect", new { value, from }, expected);

    [Fact]
    public async Task Inspect_returns_single_and_double_for_a_decimal()
    {
        var result = await Inspect("-6.25");
        Assert.Equal(
            """{"format":"single","hex":"C0C80000","sign":1,"exponentBits":"10000001","fractionBits":"10010000000000000000000","exponent":129,"bias":127,"unbiased":2,"kind":"normal","exact":"-6.25"}""",
            result[0].GetRawText());
        Assert.Equal("double", result[1].GetProperty("format").GetString());
        Assert.Equal("C019000000000000", result[1].GetProperty("hex").GetString());
    }

    [Fact]
    public async Task Inspect_reads_hex_back()
    {
        var result = await Inspect("3DCCCCCD", "hex");
        Assert.Equal(1, result.GetArrayLength());
        Assert.Equal("0.100000001490116119384765625", result[0].GetProperty("exact").GetString());
    }

    [Fact]
    public async Task Inspect_rejects_bad_input()
    {
        Assert.Equal("abc is not a number.", Error(await Inspect("abc", expected: HttpStatusCode.BadRequest), "value"));
        Assert.Equal("Enter 8 hex digits for a single or 16 for a double.", Error(await Inspect("C0", "hex", HttpStatusCode.BadRequest), "value"));
        Assert.Equal("Use decimal or hex.", Error(await Inspect("1", "octal", HttpStatusCode.BadRequest), "from"));
    }

    private Task<JsonElement> Parse(string? grammar, string? input, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/grammar/parse", new { grammar, input }, expected);

    [Theory]
    [InlineData("aabb", true)]
    [InlineData("", true)]
    [InlineData(null, true)]
    [InlineData("aab", false)]
    public async Task Parse_runs_cyk_on_the_cnf_grammar(string? input, bool accepted)
    {
        var result = await Parse("S -> aSb | ε", input);
        Assert.Equal(accepted, result.GetProperty("accepted").GetBoolean());
        Assert.Equal(accepted ? JsonValueKind.Object : JsonValueKind.Null, result.GetProperty("tree").ValueKind);
        Assert.Equal(["Original", "START", "DEL", "UNIT", "TERM", "BIN"], result.GetProperty("steps").EnumerateArray().Select(s => s.GetProperty("name").GetString()));
    }

    [Fact]
    public async Task Parse_returns_rules_table_and_tree()
    {
        var result = await Parse("S -> AB\nA -> a\nB -> b", "ab");
        Assert.Equal("""{"name":"Original","start":"S","rules":[{"left":"S","right":["A","B"]},{"left":"A","right":["a"]},{"left":"B","right":["b"]}]}""", result.GetProperty("steps")[0].GetRawText());
        Assert.Equal("""[[["A"],["B"]],[["S"]]]""", result.GetProperty("table").GetRawText());
        Assert.Equal(
            """{"symbol":"S","children":[{"symbol":"A","children":[{"symbol":"a","children":[]}]},{"symbol":"B","children":[{"symbol":"b","children":[]}]}]}""",
            result.GetProperty("tree").GetRawText());
    }

    [Fact]
    public async Task Parse_rejects_bad_input_and_input_over_the_limits()
    {
        var problem = await Parse("S -> aB", new string('a', 31), HttpStatusCode.BadRequest);
        Assert.Equal("Line 1: B has no rules.", Error(problem, "grammar"));
        Assert.Equal("Use 30 characters or fewer.", Error(problem, "input"));
        Assert.Equal("Use 30 productions or fewer.", Error(await Parse("S -> " + string.Join(" | ", Enumerable.Repeat("a", 31)), "", HttpStatusCode.BadRequest), "grammar"));
    }

    private Task<JsonElement> Analyze(string? attributes, string? dependencies, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/fd/analyze", new { attributes, dependencies }, expected);

    [Fact]
    public async Task Analyze_returns_every_step_for_the_address_schema()
    {
        var result = await Analyze("Street, City, Zip", "Street, City -> Zip\nZip -> City");

        Assert.Equal("""[["Street","City"],["Street","Zip"]]""", result.GetProperty("keys").GetRawText());
        Assert.Equal("""["Street","City","Zip"]""", result.GetProperty("prime").GetRawText());
        Assert.Equal("3NF", result.GetProperty("normalForm").GetString());
        Assert.Equal("""{"left":["Zip"],"right":["City"]}""", result.GetProperty("violation").GetRawText());
        Assert.Equal("""{"relations":[["Street","City","Zip"]],"keyAdded":false}""", result.GetProperty("synthesis").GetRawText());

        var bcnf = result.GetProperty("bcnf");
        Assert.Equal("""[["City","Zip"],["Street","Zip"]]""", bcnf.GetProperty("relations").GetRawText());
        Assert.Equal("""[{"left":["Street","City"],"right":["Zip"]}]""", bcnf.GetProperty("lost").GetRawText());
        Assert.Equal(
            """[{"relation":["Street","City","Zip"],"violation":{"left":["Zip"],"right":["City"]},"first":["City","Zip"],"second":["Street","Zip"]}]""",
            bcnf.GetProperty("steps").GetRawText());
    }

    [Fact]
    public async Task Analyze_returns_closures_with_their_steps()
    {
        var result = await Analyze("A, B, C, D", "A -> B\nB -> C");
        var first = result.GetProperty("closures")[0];
        Assert.Equal("""["A"]""", first.GetProperty("of").GetRawText());
        Assert.Equal("""["A","B","C"]""", first.GetProperty("closure").GetRawText());
        Assert.Equal("""[{"dependency":{"left":["A"],"right":["B"]},"added":["B"]},{"dependency":{"left":["B"],"right":["C"]},"added":["C"]}]""", first.GetProperty("steps").GetRawText());
        Assert.Equal("""[["A","D"]]""", result.GetProperty("keys").GetRawText());
        Assert.Equal("1NF", result.GetProperty("normalForm").GetString());
        Assert.Equal(4, result.GetProperty("closures").GetArrayLength());
    }

    [Fact]
    public async Task Analyze_accepts_missing_dependencies()
    {
        var result = await Analyze("A, B", null);
        Assert.Equal("BCNF", result.GetProperty("normalForm").GetString());
        Assert.Equal(JsonValueKind.Null, result.GetProperty("violation").ValueKind);
    }

    [Fact]
    public async Task Analyze_rejects_bad_input_and_input_over_the_limits()
    {
        Assert.Equal("Enter at least one attribute.", Error(await Analyze(null, null, HttpStatusCode.BadRequest), "attributes"));
        Assert.Equal("Line 1: C is not in the attribute list.", Error(await Analyze("A, B", "A -> C", HttpStatusCode.BadRequest), "dependencies"));
        Assert.Equal("Use 10 attributes or fewer.", Error(await Analyze("A B C D E F G H I J K", "", HttpStatusCode.BadRequest), "attributes"));

        var tooMany = string.Join('\n', Enumerable.Repeat("A -> B", 21));
        Assert.Equal("Use 20 dependencies or fewer.", Error(await Analyze("A B", tooMany, HttpStatusCode.BadRequest), "dependencies"));
    }
}
