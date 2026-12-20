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
    public async Task Parse_refuses_a_grammar_that_would_blow_up_and_long_text()
    {
        var huge = "S -> " + new string('A', 25) + "\nA -> a | ε";
        Assert.Equal("The Chomsky normal form would need more than 500 rules.", Error(await Parse(huge, "a", HttpStatusCode.BadRequest), "grammar"));
        Assert.Equal("Use 2000 characters or fewer.", Error(await Parse("S -> " + new string('a', 2000), "a", HttpStatusCode.BadRequest), "grammar"));
    }

    [Fact]
    public async Task Parse_rejects_bad_input_and_input_over_the_limits()
    {
        var problem = await Parse("S -> aB", new string('a', 31), HttpStatusCode.BadRequest);
        Assert.Equal("Line 1: B has no rules.", Error(problem, "grammar"));
        Assert.Equal("Use 30 characters or fewer.", Error(problem, "input"));
        Assert.Equal("Use 30 productions or fewer.", Error(await Parse("S -> " + string.Join(" | ", Enumerable.Repeat("a", 31)), "", HttpStatusCode.BadRequest), "grammar"));
    }

    private Task<JsonElement> NewExercise(string? kind, int? seed, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/practice/new", new { kind, seed }, expected);

    private Task<JsonElement> CheckAnswer(string? kind, int? seed, string? answer, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/practice/check", new { kind, seed, answer }, expected);

    [Fact]
    public async Task Practice_repeats_an_exercise_for_the_same_seed()
    {
        var first = await NewExercise("regex", 42);
        var again = await NewExercise("regex", 42);
        Assert.Equal(first.GetRawText(), again.GetRawText());
        Assert.Equal(42, first.GetProperty("seed").GetInt32());
        Assert.Equal(JsonValueKind.Array, first.GetProperty("states").ValueKind);

        var keys = await NewExercise("keys", null);
        Assert.True(keys.GetProperty("seed").GetInt32() > 0);
        Assert.Equal(JsonValueKind.Array, keys.GetProperty("dependencies").ValueKind);
    }

    [Fact]
    public async Task Practice_checks_a_regex_answer()
    {
        var wrong = await CheckAnswer("regex", 42, "∅");
        Assert.False(wrong.GetProperty("correct").GetBoolean());
        Assert.Equal("expected", wrong.GetProperty("acceptedBy").GetString());
        Assert.Equal(JsonValueKind.String, wrong.GetProperty("counterexample").ValueKind);

        Assert.Equal("Position 1: This ( is never closed.", Error(await CheckAnswer("regex", 42, "(a", HttpStatusCode.BadRequest), "answer"));
    }

    [Fact]
    public async Task Practice_checks_a_keys_answer()
    {
        var exercise = await NewExercise("keys", 3);
        var all = string.Join(",", exercise.GetProperty("attributes").EnumerateArray().Select(a => a.GetString()));
        var result = await CheckAnswer("keys", 3, all);
        Assert.False(result.GetProperty("correct").GetBoolean());
        Assert.Equal("not minimal", result.GetProperty("wrong")[0].GetProperty("reason").GetString());
        Assert.True(result.GetProperty("missing").GetInt32() >= 1);
    }

    [Fact]
    public async Task Practice_rejects_bad_requests()
    {
        Assert.Equal("Use regex or keys.", Error(await NewExercise("dfa", 1, HttpStatusCode.BadRequest), "kind"));
        Assert.Equal("Seed is required.", Error(await CheckAnswer("keys", null, "A", HttpStatusCode.BadRequest), "seed"));
        Assert.Equal("Use 200 characters or fewer.", Error(await CheckAnswer("regex", 1, new string('a', 201), HttpStatusCode.BadRequest), "answer"));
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

    private const string AnBn =
        "q0, a -> q1, X, R\nq0, Y -> q3, Y, R\nq0, _ -> qa, _, S\nq1, a -> q1, a, R\nq1, Y -> q1, Y, R\nq1, b -> q2, Y, L\n"
        + "q2, a -> q2, a, L\nq2, Y -> q2, Y, L\nq2, X -> q0, X, R\nq3, Y -> q3, Y, R\nq3, _ -> qa, _, S";

    private Task<JsonElement> Turing(string? rules, string? input, HttpStatusCode expected = HttpStatusCode.OK, string? accept = "qa", string? reject = "qr")
        => _client.PostJsonAsync("/api/theory/turing/run", new { rules, accept, reject, input }, expected);

    [Theory]
    [InlineData("aabb", "accepted")]
    [InlineData("", "accepted")]
    [InlineData(null, "accepted")]
    [InlineData("abb", "rejected")]
    public async Task Turing_decides_a_n_b_n(string? input, string status)
    {
        var result = await Turing(AnBn, input);
        Assert.Equal(status, result.GetProperty("status").GetString());
        Assert.False(result.GetProperty("truncated").GetBoolean());
        Assert.Equal(result.GetProperty("steps").GetInt32() + 1, result.GetProperty("trace").GetArrayLength());
    }

    [Fact]
    public async Task Turing_returns_configurations_and_the_reason_for_a_reject()
    {
        var result = await Turing(AnBn, "abb");
        Assert.Equal("""{"state":"q0","tape":"abb","head":0}""", result.GetProperty("trace")[0].GetRawText());
        Assert.Equal("""{"state":"q1","tape":"Xbb","head":1}""", result.GetProperty("trace")[1].GetRawText());
        Assert.Equal("no rule for state q3 reading b", result.GetProperty("reason").GetString());
        Assert.Equal("q3", result.GetProperty("final").GetProperty("state").GetString());
    }

    [Fact]
    public async Task Turing_stops_a_machine_that_never_halts_at_10000_steps()
    {
        var result = await Turing("q0, _ -> q0, _, R", "");
        Assert.Equal("step-limit", result.GetProperty("status").GetString());
        Assert.Equal(10000, result.GetProperty("steps").GetInt32());
        Assert.Equal(500, result.GetProperty("trace").GetArrayLength());
        Assert.True(result.GetProperty("truncated").GetBoolean());
    }

    [Fact]
    public async Task Turing_reports_rule_errors_with_the_line_number()
    {
        Assert.Equal("Line 2: the move must be L, R or S.", Error(await Turing("q0, a -> q0, a, R\nq0, b -> q0, b, Up", "", HttpStatusCode.BadRequest), "rules"));
        Assert.Equal("Line 2: q0 already has a rule for a; the machine must be deterministic.", Error(await Turing("q0, a -> q0, a, R\nq0, a -> q1, a, L", "", HttpStatusCode.BadRequest), "rules"));
    }

    [Fact]
    public async Task Turing_limits_the_rules_text_and_rejects_a_comma_in_the_input()
    {
        var rules = "q0, a -> q0, a, R" + new string(' ', 5000);
        Assert.Equal("Use 5000 characters or fewer in the rules.", Error(await Turing(rules, "", HttpStatusCode.BadRequest), "rules"));
        Assert.Equal("The input cannot contain a comma: rules are split on commas.", Error(await Turing("q0, a -> q0, a, R", "a,b", HttpStatusCode.BadRequest), "input"));
    }

    [Fact]
    public async Task Turing_checks_the_accept_and_reject_names_and_the_input()
    {
        Assert.Equal("The accept and reject states must differ.", Error(await Turing(AnBn, "", HttpStatusCode.BadRequest, "qa", "qa"), "reject"));
        Assert.Equal("Name the accept state with letters and digits only.", Error(await Turing(AnBn, "", HttpStatusCode.BadRequest, null), "accept"));
        Assert.Equal("The input cannot contain spaces or the blank symbol _.", Error(await Turing(AnBn, "a_b", HttpStatusCode.BadRequest), "input"));
    }

    [Fact]
    public async Task Turing_accepts_100_rules_and_100_characters_and_rejects_one_more()
    {
        string Rules(int n) => string.Join("\n", Enumerable.Range(1, n).Select(i => $"q{i}, a -> q{i}, a, R"));
        await Turing(Rules(100), new string('a', 100));
        Assert.Equal("Use 100 rules or fewer.", Error(await Turing(Rules(101), "", HttpStatusCode.BadRequest), "rules"));
        Assert.Equal("Use 100 characters or fewer.", Error(await Turing(AnBn, new string('a', 101), HttpStatusCode.BadRequest), "input"));
    }
}
