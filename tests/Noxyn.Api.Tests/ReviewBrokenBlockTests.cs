using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Review;

namespace Noxyn.Api.Tests;

/// <summary>A block that cannot be read keeps its card; two blocks may share a title; the note says what is wrong.</summary>
public class ReviewBrokenBlockTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private const string Trace = "```review trace asm\nWhat is left?\n--- code\nmov eax, 4\n--- answer\neax = 4\n--- why\nMOV.\n```";
    private const string Code = "```review code asm\nPut ten in EAX.\n--- start\nmov eax, 0\n--- tests\necx = 0 -> eax = 10\n--- solution\nmov eax, 10\n```";

    private static object Body(string body) => new { courseCode = "CMSC 133", title = "blocks", body, tags = Array.Empty<string>() };

    private async Task<int> NewNote(string body)
        => (await _client.PostJsonAsync("/api/notes", Body(body))).GetProperty("id").GetInt32();

    private async Task<JsonElement> Save(int id, string body)
    {
        var response = await _client.PutAsJsonAsync($"/api/notes/{id}", Body(body));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        return await response.JsonAsync();
    }

    private async Task<List<JsonElement>> Cards(int id)
    {
        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        return export.GetProperty("reviewCards").EnumerateArray().Where(c => c.GetProperty("noteId").GetInt32() == id).ToList();
    }

    private static string Text(JsonElement card, string name) => card.GetProperty(name).GetString()!;

    /// <summary>A note with this body whose cards have all been answered once, so they are in box 2.</summary>
    private async Task<(int Id, List<string> Before)> Answered(string body)
    {
        var id = await NewNote(body);
        foreach (var card in await Cards(id))
        {
            await _client.PostAsJsonAsync($"/api/review/{Text(card, "cardKey")}", new { result = "good" });
        }

        return (id, Raw(await Cards(id)));
    }

    /// <summary>Every stored field, so "unchanged" means box, due date and payload too.</summary>
    private static List<string> Raw(IEnumerable<JsonElement> cards) => cards.Select(c => c.GetRawText()).Order(StringComparer.Ordinal).ToList();

    [Theory]
    [InlineData("eax = 4", "four")]
    [InlineData("--- why", "--- because")]
    [InlineData("--- answer", "--- code")]
    [InlineData("review trace asm", "review trace python")]
    [InlineData("review trace asm", "review quiz asm")]
    public async Task A_broken_block_with_its_title_keeps_the_card_as_it_was(string from, string to)
    {
        var (id, before) = await Answered(Trace);
        await Save(id, Trace.Replace(from, to));
        Assert.Equal(before, Raw(await Cards(id)));

        // Mended, with a new explanation: the same card, the same box, the new text.
        await Save(id, Trace.Replace("MOV.", "Still MOV."));
        var card = Assert.Single(await Cards(id));
        Assert.Equal(2, card.GetProperty("box").GetInt32());
        Assert.Equal("Still MOV.", Text(card, "answer"));
    }

    [Theory]
    [InlineData("nothing now")]
    [InlineData("```review trace asm\nAnother question?\n--- code\nbroken\n```")]
    [InlineData("```review code asm\nWhat is left?\n--- start\nbroken\n```")]
    public async Task A_removed_retitled_or_other_kind_of_block_takes_the_card_with_it(string body)
    {
        var (id, _) = await Answered(Trace);
        await Save(id, body);
        Assert.Empty(await Cards(id));
    }

    [Theory]
    [InlineData("```review trace asm\n--- code\nret\n```")]
    [InlineData("```review trace asm\n\n```")]
    [InlineData("```review trace asm\nWhat is left?\n--- code\nret")]
    [InlineData("```review trace asm\nAnother question?\n--- code\nret")]
    public async Task Without_a_title_or_a_closing_fence_unclaimed_questions_are_all_kept(string broken)
    {
        var (id, before) = await Answered($"Q: gone?\nA: yes\n\n{Trace}\n\n{Code}");
        await Save(id, broken);
        var after = await Cards(id);
        Assert.Equal(["code", "trace"], after.Select(c => Text(c, "kind")).Order());
        Assert.All(after, c => Assert.Contains(c.GetRawText(), before));
    }

    [Fact]
    public async Task A_block_left_open_before_another_does_not_swallow_it()
    {
        var (id, before) = await Answered($"{Trace}\n\n{Code}");
        await Save(id, $"{Trace.TrimEnd('`')}\n{Code}");
        Assert.Equal(before, Raw(await Cards(id)));
    }

    [Fact]
    public async Task Blocks_with_the_same_title_are_separate_cards_and_the_first_keeps_the_plain_key()
    {
        var second = Trace.Replace("mov eax, 4", "mov eax, 5").Replace("eax = 4", "eax = 5");
        var (id, before) = await Answered($"{Trace}\n\n{second}");
        var keys = (await Cards(id)).Select(c => Text(c, "cardKey")).ToList();
        Assert.Equal(2, keys.Distinct().Count());
        Assert.Contains(CardParser.CardKey(id, "What is left?"), keys);

        // Breaking the first does not move the second onto the first's card.
        await Save(id, $"{Trace.Replace("eax = 4", "four")}\n\n{second}");
        Assert.Equal(before, Raw(await Cards(id)));
    }

    [Fact]
    public async Task Repeated_Q_lines_are_still_one_card()
    {
        var id = await NewNote("Q: same?\nA: one\n\nQ: same?\nA: two");
        Assert.Equal("one", Text(Assert.Single(await Cards(id)), "answer"));
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task A_Q_card_wins_over_every_block_with_its_title(bool blocksFirst)
    {
        const string Card = "Q: What  is LEFT?\nA: four";
        var (id, before) = await Answered(Card);
        var blocks = $"{Trace}\n\n{Trace}";
        var note = await Save(id, blocksFirst ? $"{blocks}\n\n{Card}" : $"{Card}\n\n{blocks}");

        // The same row: box, due date and Kind=card.
        Assert.Equal(before, Raw(await Cards(id)));
        Assert.Equal("card", Text(Assert.Single(await Cards(id)), "kind"));
        Assert.Equal(2, Problems(note).Count);
        Assert.All(Problems(note), p => Assert.Equal("A Q: card in this note has the same title, so this block is not a card.", p.Problem));
    }

    [Fact]
    public async Task Text_under_a_trace_title_is_not_part_of_the_key()
    {
        var (id, _) = await Answered(Trace);
        await Save(id, Trace.Replace("What is left?", "What is left?\nRead slowly."));
        Assert.Equal(2, Assert.Single(await Cards(id)).GetProperty("box").GetInt32());
    }

    private static List<(int Line, string Problem)> Problems(JsonElement note)
        => note.GetProperty("cardProblems").EnumerateArray().Select(p => (p.GetProperty("line").GetInt32(), Text(p, "problem"))).ToList();

    [Fact]
    public async Task Single_note_responses_say_what_is_wrong_and_where()
    {
        var created = await _client.PostJsonAsync("/api/notes", Body("Some words.\n\n" + Trace.Replace("eax = 4", "four")));
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal([(8, "The answer must look like eax = 10.")], Problems(created));
        Assert.Equal(Problems(created), Problems(await _client.GetFromJsonAsync<JsonElement>($"/api/notes/{id}")));
        Assert.Empty(Problems(await Save(id, Trace)));
    }

    [Theory]
    [InlineData("```review python\nx\n```", 1, "The first line must be review code js, asm or sql, or review trace asm or sql.")]
    [InlineData("```review trace asm\nWhat?", 1, "The block is not closed.")]
    [InlineData("```review trace asm\n--- code\nret\n```", 1, "The block has no title.")]
    [InlineData("```review trace asm\nWhat?\n--- code\nret\n--- answer\neax = 1\n```", 1, "This block needs a section --- why.")]
    [InlineData("```review trace asm\nWhat?\n--- code\nret\n--- code\n```", 5, "The section --- code is written twice.")]
    [InlineData("```review trace asm\nWhat?\n--- tests\nx\n```", 3, "This block has no use for a section --- tests.")]
    [InlineData("```review trace asm\nWhat?\n--- code\n\n--- answer\neax = 1\n--- why\nw\n```", 3, "The section --- code is empty.")]
    [InlineData("```review trace sql\nWhat?\n--- code\nx\n--- answer\nmany\n--- why\nw\n```", 6, "The answer must be the number of rows.")]
    [InlineData("```review code asm\nWhat?\n--- start\n--- tests\necx = 1 -> eax = 1\necx is 2\n--- solution\nret\n```", 6, "This test cannot be read.")]
    [InlineData("```review code asm\nWhat?\n--- start\n--- tests\necx = 1 -> eax = 1\necx = 2 -> ebx = 1\n--- solution\nret\n```", 6, "Every test must read the same register.")]
    [InlineData("```review code js\nWhat?\n--- start\n--- tests\na(1) = 1\nb(1) = 1\n--- solution\nx\n```", 6, "Every test must call the same function.")]
    [InlineData("Q: What?\nA: x\n\n```review trace asm\nWhat?\n--- code\nret\n--- answer\neax = 0\n--- why\nw\n```", 4, "A Q: card in this note has the same title, so this block is not a card.")]
    public async Task Each_problem_is_one_plain_sentence(string body, int line, string problem)
        => Assert.Equal([(line, problem)], Problems(await _client.PostJsonAsync("/api/notes", Body(body))));

    [Fact]
    public async Task The_startup_sync_keeps_a_broken_blocks_card()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
        var now = new DateTime(2026, 12, 15, 0, 0, 0, DateTimeKind.Utc);
        var note = new Note { CourseCode = "CMSC 133", Title = "old", Body = Trace.Replace("eax = 4", "four"), CreatedAt = now, UpdatedAt = now };
        db.Notes.Add(note);
        await db.SaveChangesAsync();
        var key = CardParser.CardKey(note.Id, "What is left?");
        db.ReviewCards.Add(new ReviewCard { CardKey = key, NoteId = note.Id, Question = "What is left?", Answer = "MOV.", Kind = "trace", Payload = "{}", Box = 4, DueAt = now });
        await db.SaveChangesAsync();

        await CardSync.SyncAllAsync(db, now.AddDays(1));
        var card = await db.ReviewCards.AsNoTracking().SingleAsync(c => c.NoteId == note.Id);
        Assert.Equal((4, now, "{}"), (card.Box, card.DueAt, card.Payload));
    }

    [Fact]
    public async Task A_restore_keeps_a_broken_blocks_card()
    {
        using var target = new ApiFactory();
        var client = target.CreateClient();
        var note = JsonSerializer.Serialize(Trace.Replace("eax = 4", "four"));
        var key = CardParser.CardKey(1, "What is left?");
        var file = $$"""
            {"courses":[],"tasks":[],"schedule":[],"focus":[],
             "notes":[{"id":1,"courseCode":"MATH 10","title":"x","body":{{note}},"tags":[],"createdAt":"2026-03-01T00:00:00Z","updatedAt":"2026-03-01T00:00:00Z"}],
             "reviewCards":[{"cardKey":"{{key}}","noteId":1,"question":"What is left?","answer":"MOV.","box":4,"dueAt":"2026-03-01T00:00:00Z","kind":"trace","payload":"{}"}]}
            """;
        var response = await client.PostAsync("/api/restore", new StringContent(file, Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var export = await client.GetFromJsonAsync<JsonElement>("/api/export");
        var card = Assert.Single(export.GetProperty("reviewCards").EnumerateArray());
        Assert.Equal((4, "{}"), (card.GetProperty("box").GetInt32(), Text(card, "payload")));
    }
}
