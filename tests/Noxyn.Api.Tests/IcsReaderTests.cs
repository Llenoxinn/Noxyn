using Noxyn.Api.Domain;
using Noxyn.Api.Import;

namespace Noxyn.Api.Tests;

public class IcsReaderTests
{
    private static string Calendar(params string[] eventLines)
        => string.Join("\r\n", ["BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT", .. eventLines, "END:VEVENT", "END:VCALENDAR", ""]);

    private static IcsEvent One(params string[] eventLines) => Assert.Single(IcsReader.Parse(Calendar(eventLines))!.Events);

    [Fact]
    public void Text_that_is_not_a_calendar_is_refused() => Assert.Null(IcsReader.Parse("title,due\nLab,2026-03-06"));

    [Fact]
    public void Folded_lines_and_escapes_are_undone()
    {
        var e = One("UID:1@uvec", "SUMMARY:Lab report\\, part", "  2", "DESCRIPTION:Line one\\nC:\\\\lab\\; done", "DTSTART:20260306T155900Z");
        Assert.Equal("Lab report, part 2", e.Title);
        Assert.Equal("Line one\nC:\\lab; done", e.Details);
    }

    [Theory]
    [InlineData("DTSTART:20260306T155900Z", "2026-03-06T15:59:00Z")]
    [InlineData("DTSTART:20260306T155959Z", "2026-03-06T15:59:00Z")] // seconds are dropped
    [InlineData("DTSTART;TZID=Asia/Manila:20260306T235900", "2026-03-06T15:59:00Z")]
    [InlineData("DTSTART;TZID=\"America/New_York\":20260306T090000", "2026-03-06T14:00:00Z")]
    [InlineData("DTSTART:20260306T235900", "2026-03-06T15:59:00Z")] // no zone reads as Manila
    [InlineData("DTSTART;VALUE=DATE:20260306", "2026-03-06T15:59:00Z")] // all day is due 23:59 Manila
    public void Dates_become_utc(string line, string expected)
    {
        var due = One("UID:1", "SUMMARY:x", line).DueAt;
        Assert.Equal(DateTimeKind.Utc, due.Kind);
        Assert.Equal(expected, due.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'"));
    }

    [Fact]
    public void An_alarm_inside_an_event_does_not_replace_its_fields()
    {
        var e = One("UID:1", "SUMMARY:Quiz", "BEGIN:VALARM", "DESCRIPTION:Reminder", "END:VALARM", "DESCRIPTION:Chapter 3", "DTSTART:20260306T010000Z");
        Assert.Equal("Chapter 3", e.Details);
    }

    [Theory]
    [InlineData("SUMMARY:a", "DTSTART:20260306T010000Z", "no UID")]
    [InlineData("UID:1", "SUMMARY:a", "no date")]
    [InlineData("UID:1", "DTSTART;TZID=Nowhere/Land:20260306T010000", "no date")]
    [InlineData("UID:1", "DTSTART:00010101T000000", "no date")]
    [InlineData("UID:1\r\nSTATUS:CANCELLED", "DTSTART:20260306T010000Z", "cancelled")]
    public void Unusable_events_are_skipped_with_a_reason(string first, string second, string reason)
    {
        var file = IcsReader.Parse(Calendar(first, second))!;
        Assert.Empty(file.Events);
        Assert.Contains(reason, Assert.Single(file.Skipped));
    }

    [Fact]
    public void A_changed_occurrence_gets_its_own_id_and_repeats_are_flagged()
    {
        var text = Calendar("UID:w", "SUMMARY:Weekly", "DTSTART:20260306T010000Z", "RRULE:FREQ=WEEKLY")
            .Replace("END:VCALENDAR", "BEGIN:VEVENT\r\nUID:w\r\nRECURRENCE-ID:20260313T010000Z\r\nSUMMARY:Weekly moved\r\nDTSTART:20260314T010000Z\r\nEND:VEVENT\r\nEND:VCALENDAR");
        var events = IcsReader.Parse(text)!.Events;
        Assert.Equal(["w", "w/20260313T010000Z"], events.Select(e => e.Id));
        Assert.Equal([true, false], events.Select(e => e.Repeats));
    }

    [Theory]
    [InlineData("CMSC 127-A 2S2526", "CMSC 127")]
    [InlineData("cmsc141_hw", "CMSC 141")]
    [InlineData("ARTS 10 essay", null)]
    [InlineData("Dojo night", null)]
    public void The_course_is_guessed_from_its_code(string text, string? expected) => Assert.Equal(expected, ImportRules.GuessCourse(text));

    [Theory]
    [InlineData("Midterm exam", TaskType.Exam)]
    [InlineData("Quiz 3 is due", TaskType.Quiz)]
    [InlineData("Final project", TaskType.Assignment)]
    [InlineData("Read the example", TaskType.Assignment)]
    public void The_type_is_guessed_from_the_title(string title, TaskType expected) => Assert.Equal(expected, ImportRules.GuessType(title));
}
