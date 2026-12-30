using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Tests;

public class AbsenceRulesTests
{
    private static ScheduleSlot Slot(int day = 1, string start = "09:00", string end = "10:30", DateOnly? first = null, DateOnly? last = null)
        => new() { CourseCode = "CMSC 141", DayOfWeek = day, StartTime = start, EndTime = end, StartDate = first, EndDate = last };

    private static AbsenceSummary Summary(double missed, ScheduleSlot[]? slots = null, AbsenceLimit? limit = null)
    {
        slots ??= [Slot()];
        List<Absence> absences = missed > 0 ? [new() { CourseCode = "CMSC 141", Hours = missed }] : [];
        return AbsenceRules.Summarize("CMSC 141", limit, new ClassCalendar(slots, null, null), slots, absences);
    }

    [Theory]
    [InlineData(0, 9.6, "ok")]
    [InlineData(8.1, 1.5, "ok")] // one more 1.5 h class lands exactly on the limit
    [InlineData(8.5, 1.1, "near")]
    [InlineData(9.6, 0, "near")]
    [InlineData(10, -0.4, "over")]
    public void Forty_eight_hours_at_20_percent_allow_9_6_and_warn_before_it_is_passed(double missed, double left, string status)
    {
        var s = Summary(missed, limit: new AbsenceLimit { CourseCode = "CMSC 141", ClassHours = 48 });
        Assert.Equal(9.6, s.LimitHours);
        Assert.Equal(left, s.RemainingHours);
        Assert.Equal(status, s.Status);
    }

    [Fact]
    public void Without_semester_dates_there_is_no_limit() => Assert.Equal("unknown", Summary(3).Status);

    [Fact]
    public void Class_hours_count_every_meeting_between_the_first_and_last_date()
    {
        // Mondays 2 to 30 March 2026: five meetings. The Friday lab has its own last date: 6 and 13 March.
        ScheduleSlot[] slots = [Slot(), Slot(5, "13:00", "16:00", last: new(2026, 3, 13))];
        var calendar = new ClassCalendar(slots, new(2026, 3, 1), new(2026, 3, 30));
        Assert.Equal(5 * 1.5 + 2 * 3, calendar.TotalHours("CMSC 141"));
        Assert.Null(calendar.TotalHours("ARTS 1"));
        Assert.Single(calendar.On(new(2026, 3, 13)));
        Assert.Empty(calendar.On(new(2026, 3, 20)));
    }
}

public class AbsenceApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static async Task<JsonElement> CourseAsync(HttpClient client, string code)
        => (await client.GetFromJsonAsync<JsonElement>("/api/absences")).EnumerateArray().Single(s => s.GetProperty("courseCode").GetString() == code);

    [Fact]
    public async Task Absences_can_be_logged_limited_and_removed()
    {
        Assert.Equal(HttpStatusCode.OK, (await _client.PutAsJsonAsync("/api/absences/limits/CMSC 141", new { percent = 20, classHours = 48 })).StatusCode);
        var absence = await _client.PostJsonAsync("/api/absences", new { courseCode = "CMSC 141", date = "2026-03-03", hours = 1.5, note = " Flu " });
        Assert.Equal("Flu", absence.GetProperty("note").GetString());

        var course = await CourseAsync(_client, "CMSC 141");
        Assert.Equal(8.1, course.GetProperty("remainingHours").GetDouble());

        var url = $"/api/absences/{absence.GetProperty("id").GetInt32()}";
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync(url)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync(url)).StatusCode);
    }

    [Theory]
    [InlineData("DOJO", 1.5, "courseCode")]
    [InlineData("CMSC 141", 0, "hours")]
    [InlineData("CMSC 141", 25, "hours")]
    public async Task Bad_absences_are_rejected(string courseCode, double hours, string field)
    {
        var response = await _client.PostAsJsonAsync("/api/absences", new { courseCode, date = "2026-03-03", hours });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _));
    }

    [Fact]
    public async Task Restore_brings_absences_back_and_an_older_file_leaves_them_alone()
    {
        using var other = new ApiFactory();
        var client = other.CreateClient();
        await client.PostJsonAsync("/api/absences", new { courseCode = "PE 2", date = "2026-03-03", hours = 2 });
        await client.PutAsJsonAsync("/api/absences/limits/PE 2", new { percent = 10 });
        var export = JsonNode.Parse(await client.GetStringAsync("/api/export"))!.AsObject();

        await client.PostJsonAsync("/api/absences", new { courseCode = "PE 2", date = "2026-03-10", hours = 2 });
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var restored = await CourseAsync(client, "PE 2");
        Assert.Equal(1, restored.GetProperty("absences").GetArrayLength());
        Assert.Equal(10, restored.GetProperty("percent").GetDouble());

        export["absences"]![0]!["courseCode"] = "DOJO";
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);

        export.Remove("absences");
        export.Remove("absenceLimits");
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal(2, (await CourseAsync(client, "PE 2")).GetProperty("usedHours").GetDouble());
    }
}
