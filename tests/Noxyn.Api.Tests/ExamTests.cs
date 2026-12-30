using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Tests;

public class ExamBlocksTests
{
    private static readonly DateTime Exam = new(2026, 3, 13, 2, 0, 0, DateTimeKind.Utc); // Friday 10:00 in Manila

    private static DateTime Manila(int day, int hour) => new DateTimeOffset(2026, 3, day, hour, 0, 0, TimeSpan.FromHours(8)).UtcDateTime;

    private static ClassCalendar Classes(params ScheduleSlot[] slots) => new(slots, null, null);

    [Fact]
    public void One_block_a_day_then_two_a_day_in_the_last_three_days()
    {
        var blocks = ExamBlocks.Suggest(Manila(1, 8), Exam, Classes());
        Assert.Equal(4 + 3 * 2, blocks.Count);
        Assert.Equal(Manila(6, 19), blocks[0].StartAt);
        Assert.Equal([Manila(12, 16), Manila(12, 19)], blocks.TakeLast(2).Select(b => b.StartAt));
    }

    [Fact]
    public void Blocks_avoid_classes_and_times_already_past()
    {
        // Thursday evening class. It is Thursday 15:00, so only the 16:00 block is left.
        var evening = new ScheduleSlot { CourseCode = "CMSC 141", DayOfWeek = 4, StartTime = "19:30", EndTime = "21:00" };
        Assert.Equal([Manila(12, 16)], ExamBlocks.Suggest(Manila(12, 15), Exam, Classes(evening)).Select(b => b.StartAt));
    }

    [Fact]
    public void No_blocks_on_the_exam_day_or_after_it()
    {
        Assert.Empty(ExamBlocks.Suggest(Manila(13, 7), Exam, Classes()));
        Assert.Empty(ExamBlocks.Suggest(Manila(20, 7), Exam, Classes()));
    }
}

public sealed class ExamApiTests : IDisposable
{
    private readonly ApiFactory _factory = new();
    private readonly HttpClient _client;

    public ExamApiTests() => _client = _factory.CreateClient();

    public void Dispose() => _factory.Dispose();

    private async Task<int> TaskAsync(string type = "exam")
        => (await _client.PostJsonAsync("/api/tasks", new { title = "Midterm", courseCode = "CMSC 141", type, priority = "high", dueAt = "2099-03-13T02:00:00Z" })).GetProperty("id").GetInt32();

    private async Task<int> NoteAsync(string question)
        => (await _client.PostJsonAsync("/api/notes", new { courseCode = "CMSC 141", title = question, body = $"Q: {question}\nA: answer", tags = Array.Empty<string>() })).GetProperty("id").GetInt32();

    private Task<HttpResponseMessage> ChooseAsync(int task, params int[] noteIds) => _client.PutAsJsonAsync($"/api/exams/{task}/notes", new { noteIds });

    [Fact]
    public async Task Only_cards_from_the_chosen_notes_are_listed()
    {
        var task = await TaskAsync();
        var wanted = await NoteAsync("chosen");
        await NoteAsync("other");

        var empty = await _client.GetFromJsonAsync<JsonElement>($"/api/exams/{task}");
        Assert.Equal(0, empty.GetProperty("dueCards").GetArrayLength());

        var plan = await (await ChooseAsync(task, wanted, wanted)).JsonAsync();
        Assert.Equal(["chosen"], plan.GetProperty("dueCards").EnumerateArray().Select(c => c.GetProperty("question").GetString()));

        await _client.DeleteAsync($"/api/notes/{wanted}");
        var after = await _client.GetFromJsonAsync<JsonElement>($"/api/exams/{task}");
        Assert.Equal(0, after.GetProperty("noteIds").GetArrayLength());
    }

    [Fact]
    public async Task Only_exams_have_a_plan_and_notes_must_exist()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/exams/{await TaskAsync("quiz")}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await ChooseAsync(await TaskAsync(), 999)).StatusCode);
    }

    [Fact]
    public async Task Restore_keeps_the_chosen_notes_and_refuses_links_to_missing_ones()
    {
        var task = await TaskAsync();
        var note = await NoteAsync("chosen");
        await ChooseAsync(task, note);
        var export = JsonNode.Parse(await _client.GetStringAsync("/api/export"))!.AsObject();

        await ChooseAsync(task);
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var plan = await _client.GetFromJsonAsync<JsonElement>($"/api/exams/{task}");
        Assert.Equal([note], plan.GetProperty("noteIds").EnumerateArray().Select(n => n.GetInt32()));

        export["examNotes"]![0]!["noteId"] = 999;
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/restore", export)).StatusCode);
    }
}
