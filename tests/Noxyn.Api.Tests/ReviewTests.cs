using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class ReviewTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private async Task<int> NewNote(string course, string body, string title = "cards")
    {
        var created = await _client.PostJsonAsync("/api/notes", new { courseCode = course, title, body, tags = Array.Empty<string>() });
        return created.GetProperty("id").GetInt32();
    }

    private async Task<List<JsonElement>> Due(string course)
        => (await _client.GetFromJsonAsync<JsonElement>($"/api/review/due?courseCode={Uri.EscapeDataString(course)}")).EnumerateArray().ToList();

    private Task<HttpResponseMessage> Put(int id, string course, string body, string title = "cards")
        => _client.PutAsJsonAsync($"/api/notes/{id}", new { courseCode = course, title, body, tags = Array.Empty<string>() });

    [Fact]
    public async Task Saving_a_note_creates_box_one_cards_due_now()
    {
        var id = await NewNote("ARTS 1", "Q: Who painted it?\nA: Amorsolo\n\nQ: When?\nA: 1950", "Art history");

        var cards = (await Due("ARTS 1")).Where(c => c.GetProperty("noteId").GetInt32() == id).ToList();
        Assert.Equal(2, cards.Count);
        var card = cards.Single(c => c.GetProperty("question").GetString() == "Who painted it?");
        Assert.Equal("Amorsolo", card.GetProperty("answer").GetString());
        Assert.Equal(1, card.GetProperty("box").GetInt32());
        Assert.Equal(id, card.GetProperty("noteId").GetInt32());
        Assert.Equal("Art history", card.GetProperty("noteTitle").GetString());
        Assert.Equal("ARTS 1", card.GetProperty("courseCode").GetString());
        Assert.Matches("^[0-9a-f]{40}$", card.GetProperty("cardKey").GetString()!);
        Assert.EndsWith("Z", card.GetProperty("dueAt").GetString());
    }

    [Fact]
    public async Task Good_from_box_one_moves_to_box_two_due_in_two_days()
    {
        await NewNote("MATH 10", "Q: limit?\nA: approach");
        var key = (await Due("MATH 10")).Single().GetProperty("cardKey").GetString();

        var before = DateTime.UtcNow;
        var response = await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var card = await response.JsonAsync();
        Assert.Equal(2, card.GetProperty("box").GetInt32());
        var due = card.GetProperty("dueAt").GetDateTime().ToUniversalTime();
        Assert.InRange((due - before).TotalDays, 1.99, 2.01);
        Assert.Empty(await Due("MATH 10"));
    }

    [Fact]
    public async Task Again_returns_to_box_one_due_today()
    {
        await NewNote("PE 2", "Q: reps?\nA: ten");
        var key = (await Due("PE 2")).Single().GetProperty("cardKey").GetString();
        await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });

        var card = await (await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "again" })).JsonAsync();
        Assert.Equal(1, card.GetProperty("box").GetInt32());
        Assert.Single(await Due("PE 2"));
    }

    [Fact]
    public async Task Editing_the_answer_keeps_the_card_but_changing_the_question_makes_a_new_one()
    {
        var id = await NewNote("CMSC 106", "Q: What is a stack?\nA: LIFO");
        var key = (await Due("CMSC 106")).Single().GetProperty("cardKey").GetString();
        await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });

        await Put(id, "CMSC 106", "Q: What is a stack?\nA: Last in, first out");
        var kept = await (await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" })).JsonAsync();
        Assert.Equal(3, kept.GetProperty("box").GetInt32());
        Assert.Equal("Last in, first out", kept.GetProperty("answer").GetString());

        await Put(id, "CMSC 106", "Q: What is a queue?\nA: FIFO");
        var due = await Due("CMSC 106");
        Assert.Single(due);
        Assert.Equal("What is a queue?", due[0].GetProperty("question").GetString());
        Assert.Equal(1, due[0].GetProperty("box").GetInt32());
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" })).StatusCode);
    }

    [Fact]
    public async Task Deleting_a_note_deletes_its_cards()
    {
        var id = await NewNote("CMSC 127", "Q: SQL?\nA: query language");
        Assert.Single(await Due("CMSC 127"));

        await _client.DeleteAsync($"/api/notes/{id}");
        Assert.Empty(await Due("CMSC 127"));
    }

    [Fact]
    public async Task Duplicate_questions_in_one_note_make_one_card()
    {
        await NewNote("CMSC 133", "Q: same?\nA: one\n\nQ: Same?\nA: two");
        Assert.Single(await Due("CMSC 133"));
    }

    [Fact]
    public async Task Invalid_result_is_400_and_unknown_card_is_404()
    {
        await NewNote("CMSC 141", "Q: DFA?\nA: machine");
        var key = (await Due("CMSC 141")).Single().GetProperty("cardKey").GetString();

        var bad = await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "maybe" });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.True((await bad.JsonAsync()).GetProperty("errors").TryGetProperty("result", out _));

        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsJsonAsync("/api/review/nope", new { result = "good" })).StatusCode);
    }

    [Fact]
    public async Task Stats_count_due_cards_per_course_and_report_the_next_due_date()
    {
        await NewNote("ARTS 1", "Q: stats a?\nA: a\n\nQ: stats b?\nA: b", "stats note");
        var key = (await Due("ARTS 1")).First(c => c.GetProperty("question").GetString() == "stats a?").GetProperty("cardKey").GetString();
        await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });

        var stats = await _client.GetFromJsonAsync<JsonElement>("/api/review/stats");
        Assert.True(stats.GetProperty("total").GetInt32() >= 1);
        var arts = stats.GetProperty("byCourse").EnumerateArray().Single(c => c.GetProperty("courseCode").GetString() == "ARTS 1");
        Assert.True(arts.GetProperty("due").GetInt32() >= 1);
        Assert.EndsWith("Z", stats.GetProperty("nextDueAt").GetString());
    }

    [Fact]
    public async Task Stats_count_the_cards_in_each_of_the_five_boxes()
    {
        await NewNote("ARTS 1", "Q: box one?\nA: yes\n\nQ: box two?\nA: yes", "boxes");
        var before = await Boxes();
        var key = (await Due("ARTS 1")).First(c => c.GetProperty("question").GetString() == "box two?").GetProperty("cardKey").GetString();
        await _client.PostAsJsonAsync($"/api/review/{key}", new { result = "good" });

        var after = await Boxes();
        Assert.Equal(5, after.Count);
        Assert.Equal(before[0] - 1, after[0]);
        Assert.Equal(before[1] + 1, after[1]);

        async Task<List<int>> Boxes() => (await _client.GetFromJsonAsync<JsonElement>("/api/review/stats"))
            .GetProperty("boxes").EnumerateArray().Select(b => b.GetInt32()).ToList();
    }

    [Fact]
    public async Task Export_includes_review_cards()
    {
        await NewNote("ARTS 1", "Q: exported?\nA: yes", "exp");
        var export = await (await _client.GetAsync("/api/export")).JsonAsync();
        Assert.Contains(export.GetProperty("reviewCards").EnumerateArray(), c => c.GetProperty("question").GetString() == "exported?");
    }
}
