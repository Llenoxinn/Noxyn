using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Noxyn.Api.Review;

namespace Noxyn.Api.Tests;

/// <summary>Code questions written inside notes as fenced "review" blocks.</summary>
public class ReviewBlockParserTests
{
    private const string Js = """
        ```review code js
        Accept strings with an even number of 0s.
        Write accepts(w).
        It gets a string of 0s and 1s.
        --- start
        function accepts(w) {
          return false;
        }
        --- tests
        accepts("") = true # the empty string
        accepts("1011") = false
        --- solution
        const accepts = (w) => w.split('0').length % 2 === 1;
        ```
        """;

    private const string Asm = """
        ```review code asm
        Add up every number from 1 to ECX.
        Leave the total in EAX.
        --- start
                mov eax, 0

        --- tests
        ecx = 1 -> eax = 1
        ecx = 4, edx = 2 -> eax = 10
        --- solution
        mov eax, 10
        ```
        """;

    private const string Sql = """
        ~~~review code sql
        Name everyone with a book still out.
        --- start
        SELECT name FROM students
        --- tables
        CREATE TABLE students (name TEXT);
        INSERT INTO students VALUES ('Ana'), ('Cy');
        --- tests
        the library = [["Ana"],["Cy"]]
        --- solution
        SELECT name FROM students ORDER BY name;
        ~~~
        """;

    private const string TraceAsm = """
        ```review trace asm
        What is in EAX when this stops?
        --- code
        mov eax, 4
        ret
        --- answer
        eax = 4
        --- why
        MOV puts 4 in EAX.
        ```
        """;

    private const string TraceSql = """
        ```review trace sql
        How many rows come back?
        --- code
        SELECT * FROM t;
        --- answer
        2
        --- why
        Both rows.
        --- tables
        CREATE TABLE t (id INTEGER); INSERT INTO t VALUES (1), (2);
        ```
        """;

    private static ParsedCard One(string markdown) => Assert.Single(CardParser.Parse(markdown));

    private static JsonElement Payload(ParsedCard card) => JsonDocument.Parse(card.Payload!).RootElement;

    [Fact]
    public void A_JavaScript_question()
    {
        var card = One(Js);
        Assert.Equal("code", card.Kind);
        Assert.Equal("Accept strings with an even number of 0s.", card.Question);
        Assert.Equal("Write accepts(w).\nIt gets a string of 0s and 1s.", card.Answer);
        var p = Payload(card);
        Assert.Equal("js", p.GetProperty("lang").GetString());
        Assert.Equal("accepts", p.GetProperty("fn").GetString());
        Assert.Equal("function accepts(w) {\n  return false;\n}", p.GetProperty("src").GetString());
        Assert.StartsWith("const accepts", p.GetProperty("fix").GetString());
        var tests = p.GetProperty("tests");
        Assert.Equal("""[{"show":"the empty string","in":[""],"want":true},{"show":"1011","in":["1011"],"want":false}]""", tests.GetRawText());
    }

    [Fact]
    public void An_x86_question_keeps_its_indentation()
    {
        var p = Payload(One(Asm));
        Assert.Equal("eax", p.GetProperty("out").GetString());
        Assert.Equal("        mov eax, 0", p.GetProperty("src").GetString());
        Assert.Equal(
            """[{"show":"ecx = 1","regs":{"ecx":1},"want":1},{"show":"ecx = 4, edx = 2","regs":{"ecx":4,"edx":2},"want":10}]""",
            p.GetProperty("tests").GetRawText());
    }

    [Fact]
    public void A_SQL_question_takes_its_row_order_from_the_solution()
    {
        var p = Payload(One(Sql));
        Assert.StartsWith("CREATE TABLE students", p.GetProperty("setup").GetString());
        Assert.True(p.GetProperty("ordered").GetBoolean());
        Assert.Equal("""[{"show":"the library","want":[["Ana"],["Cy"]]}]""", p.GetProperty("tests").GetRawText());
        Assert.False(Payload(One(Sql.Replace(" ORDER BY name", ""))).GetProperty("ordered").GetBoolean());
    }

    [Fact]
    public void Trace_questions_in_both_languages()
    {
        var asm = One(TraceAsm);
        Assert.Equal("trace", asm.Kind);
        Assert.Equal("MOV puts 4 in EAX.", asm.Answer);
        Assert.Equal("eax", Payload(asm).GetProperty("out").GetString());
        Assert.Equal("4", Payload(asm).GetProperty("answer").GetString());

        var sql = Payload(One(TraceSql));
        Assert.Equal("2", sql.GetProperty("answer").GetString());
        Assert.False(sql.TryGetProperty("out", out _));
        Assert.StartsWith("CREATE TABLE t", sql.GetProperty("setup").GetString());
    }

    [Fact]
    public void Several_blocks_and_cards_in_one_note_and_no_cards_from_lines_inside_a_block()
    {
        var withQ = TraceAsm.Replace("ret", "ret\nQ: inside?\nA: no");
        var cards = CardParser.Parse($"Q: before?\nA: yes\n{Js}\n{withQ}\n\nQ: after?\nA: yes");
        Assert.Equal(["card", "code", "trace", "card"], cards.Select(c => c.Kind));
        Assert.DoesNotContain(cards, c => c.Question == "inside?");
        Assert.Null(cards[0].Payload);
    }

    [Theory]
    [InlineData("--- solution", "--- solutions")]
    [InlineData("accepts(\"1011\") = false", "accepts(\"1011\") is false")]
    [InlineData("accepts(\"1011\") = false", "other(\"1011\") = false")]
    [InlineData("accepts(\"1011\") = false", "accepts(1011x) = false")]
    [InlineData("--- tests", "--- start\n--- tests")]
    [InlineData("--- tests", "--- why\nbecause\n--- tests")]
    [InlineData("review code js", "review code python")]
    [InlineData("review code js", "review code")]
    [InlineData("review code js", "review quiz js")]
    [InlineData("review code js", "review trace js")]
    public void A_broken_block_is_no_card_and_its_lines_stay_out(string from, string to)
    {
        var card = One($"{Js.Replace(from, to)}\n\nQ: after?\nA: yes");
        Assert.Equal("after?", card.Question);
    }

    [Fact]
    public void Broken_tests_answers_and_missing_tables_are_no_card()
    {
        Assert.Empty(CardParser.Parse(Asm.Replace("ecx = 1 -> eax = 1", "ecx = 1 -> ebx = 1")));
        Assert.Empty(CardParser.Parse(Asm.Replace("ecx = 1 ->", "zzz = 1 ->")));
        Assert.Empty(CardParser.Parse(Sql.Replace("--- tables\nCREATE", "CREATE").Replace("--- tables\r\nCREATE", "CREATE")));
        Assert.Empty(CardParser.Parse(Sql.Replace("""[["Ana"],["Cy"]]""", """["Ana","Cy"]""")));
        Assert.Empty(CardParser.Parse(TraceAsm.Replace("eax = 4", "four")));
        Assert.Empty(CardParser.Parse(TraceSql.Replace("\n2\n", "\ntwo\n").Replace("\r\n2\r\n", "\r\ntwo\r\n")));
    }

    [Fact]
    public void An_unclosed_block_hides_the_rest_of_the_note()
    {
        var cards = CardParser.Parse($"Q: before?\nA: yes\n{TraceAsm.TrimEnd('`')}\nQ: after?\nA: yes");
        Assert.Equal("before?", Assert.Single(cards).Question);
    }

    [Fact]
    public void Windows_line_ends_read_the_same()
        => Assert.Equal(One(Js.ReplaceLineEndings("\n")), One(Js.ReplaceLineEndings("\r\n")));
}

public class ReviewBlockApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private const string Block = "```review trace asm\nWhat is left?\n--- code\nmov eax, 4\n--- answer\neax = 4\n--- why\nMOV.\n```";

    private static object Note(string course, string body) => new { courseCode = course, title = "trace", body, tags = Array.Empty<string>() };

    private async Task<int> NewNote(string course, string body)
        => (await _client.PostJsonAsync("/api/notes", Note(course, body))).GetProperty("id").GetInt32();

    private async Task<List<JsonElement>> Due(string course)
        => (await _client.GetFromJsonAsync<JsonElement>($"/api/review/due?courseCode={Uri.EscapeDataString(course)}")).EnumerateArray().ToList();

    [Fact]
    public async Task Editing_the_answer_keeps_the_box_and_deleting_the_block_removes_the_card()
    {
        var id = await NewNote("CMSC 133", Block);
        var card = Assert.Single(await Due("CMSC 133"));
        Assert.Equal("trace", card.GetProperty("kind").GetString());
        var key = card.GetProperty("cardKey").GetString();
        await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });

        await _client.PutAsJsonAsync($"/api/notes/{id}", Note("CMSC 133", Block.Replace("4", "5")));
        var response = await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });
        var kept = await response.JsonAsync();
        Assert.Equal(3, kept.GetProperty("box").GetInt32());
        Assert.Contains("mov eax, 5", kept.GetProperty("payload").GetString());

        await _client.PutAsJsonAsync($"/api/notes/{id}", Note("CMSC 133", "nothing now"));
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" })).StatusCode);
    }

    [Fact]
    public async Task A_broken_block_still_saves_the_note_and_plain_cards_stay_plain()
    {
        var response = await _client.PostAsJsonAsync("/api/notes", Note("MATH 10", "```review trace python\nx\n```\nQ: limit?\nA: approach"));
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var card = Assert.Single(await Due("MATH 10"));
        Assert.Equal("card", card.GetProperty("kind").GetString());
        Assert.Equal(JsonValueKind.Null, card.GetProperty("payload").ValueKind);
    }

    [Fact]
    public async Task Stats_say_how_many_code_questions_there_are()
    {
        await NewNote("PE 2", Block + "\n\nQ: reps?\nA: ten");
        var stats = await _client.GetFromJsonAsync<JsonElement>("/api/review/stats?course=PE%202");
        Assert.Equal(1, stats.GetProperty("questions").GetInt32());
    }

    [Fact]
    public async Task Export_and_restore_carry_the_kind_and_payload()
    {
        using var source = new ApiFactory();
        var client = source.CreateClient();
        await client.PostJsonAsync("/api/notes", Note("CMSC 133", Block + "\n\nQ: a?\nA: b"));
        var file = await client.GetStringAsync("/api/export");
        Assert.Contains("\"kind\":\"trace\"", file);

        using var target = new ApiFactory();
        var other = target.CreateClient();
        Assert.Equal(HttpStatusCode.OK, (await other.PostAsync("/api/restore", Json(file))).StatusCode);
        Assert.Equal(file, await other.GetStringAsync("/api/export"));
    }

    private static StringContent Json(string json) => new(json, System.Text.Encoding.UTF8, "application/json");

    private static string File(string card) => $$"""
        {"courses":[],"tasks":[],"schedule":[],"focus":[],
         "notes":[{"id":1,"courseCode":"MATH 10","title":"x","body":"Q: q?\nA: a","tags":[],"createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"}],
         "reviewCards":[{{card}}]}
        """;

    [Fact]
    public async Task A_file_from_before_code_questions_restores_as_plain_cards_with_their_box()
    {
        using var target = new ApiFactory();
        var client = target.CreateClient();
        var key = CardParser.CardKey(1, "q?");
        var file = File($$"""{"cardKey":"{{key}}","noteId":1,"question":"q?","answer":"a","box":4,"dueAt":"2026-03-01T00:00:00Z"}""");
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsync("/api/restore", Json(file))).StatusCode);

        var export = JsonDocument.Parse(await client.GetStringAsync("/api/export")).RootElement;
        var card = Assert.Single(export.GetProperty("reviewCards").EnumerateArray());
        Assert.Equal("card", card.GetProperty("kind").GetString());
        Assert.Equal(4, card.GetProperty("box").GetInt32());
    }

    [Theory]
    [InlineData("\"kind\":\"quiz\"")]
    [InlineData("\"kind\":null")]
    [InlineData("\"kind\":\"code\"")]
    [InlineData("\"kind\":\"trace\",\"payload\":\"[1]\"")]
    public async Task A_restore_file_with_a_bad_kind_or_payload_is_refused(string fields)
    {
        using var target = new ApiFactory();
        var file = File($$"""{"cardKey":"k","noteId":1,"question":"q","answer":"a","box":1,"dueAt":"2026-03-01T00:00:00Z",{{fields}}}""");
        var response = await target.CreateClient().PostAsync("/api/restore/preview", Json(file));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
