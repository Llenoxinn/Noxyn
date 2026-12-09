using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class ScheduleTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Slot(string courseCode = "CMSC 141", int day = 1, string start = "09:00", string end = "10:00", string? room = "Rm 1", string kind = "lecture")
        => new { courseCode, dayOfWeek = day, startTime = start, endTime = end, room, kind };

    [Fact]
    public async Task Post_creates_a_slot()
    {
        var slot = await _client.PostJsonAsync("/api/schedule", Slot("CMSC 127", 3, "13:00", "14:30", "ICTC 2", "lab"));
        Assert.True(slot.GetProperty("id").GetInt32() > 0);
        Assert.Equal("CMSC 127", slot.GetProperty("courseCode").GetString());
        Assert.Equal(3, slot.GetProperty("dayOfWeek").GetInt32());
        Assert.Equal("13:00", slot.GetProperty("startTime").GetString());
        Assert.Equal("14:30", slot.GetProperty("endTime").GetString());
        Assert.Equal("ICTC 2", slot.GetProperty("room").GetString());
        Assert.Equal("lab", slot.GetProperty("kind").GetString());
    }

    [Fact]
    public async Task Get_sorts_by_day_then_start_time()
    {
        // Fresh class fixture per test class, so clear anything other tests added by reading only our course.
        await _client.PostJsonAsync("/api/schedule", Slot("PE 2", 5, "08:00", "09:00"));
        await _client.PostJsonAsync("/api/schedule", Slot("PE 2", 2, "15:00", "16:00"));
        await _client.PostJsonAsync("/api/schedule", Slot("PE 2", 2, "07:30", "08:30"));
        await _client.PostJsonAsync("/api/schedule", Slot("PE 2", 0, "10:00", "11:00"));

        var all = await _client.GetFromJsonAsync<JsonElement>("/api/schedule");
        var mine = all.EnumerateArray()
            .Where(s => s.GetProperty("courseCode").GetString() == "PE 2")
            .Select(s => (s.GetProperty("dayOfWeek").GetInt32(), s.GetProperty("startTime").GetString()))
            .ToList();
        Assert.Equal([(0, "10:00"), (2, "07:30"), (2, "15:00"), (5, "08:00")], mine);

        var order = all.EnumerateArray().Select(s => (s.GetProperty("dayOfWeek").GetInt32(), s.GetProperty("startTime").GetString()!)).ToList();
        Assert.Equal(order.OrderBy(x => x.Item1).ThenBy(x => x.Item2, StringComparer.Ordinal), order);
    }

    [Fact]
    public async Task Put_updates_and_404s_for_unknown_id()
    {
        var created = await _client.PostJsonAsync("/api/schedule", Slot());
        var id = created.GetProperty("id").GetInt32();

        var response = await _client.PutAsJsonAsync($"/api/schedule/{id}", Slot("ARTS 1", 4, "10:00", "11:30", null, "other"));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var updated = await response.JsonAsync();
        Assert.Equal("ARTS 1", updated.GetProperty("courseCode").GetString());
        Assert.Equal(4, updated.GetProperty("dayOfWeek").GetInt32());
        Assert.Equal(JsonValueKind.Null, updated.GetProperty("room").ValueKind);

        Assert.Equal(HttpStatusCode.NotFound, (await _client.PutAsJsonAsync("/api/schedule/99999", Slot())).StatusCode);
    }

    [Fact]
    public async Task Delete_removes_and_404s_for_unknown_id()
    {
        var created = await _client.PostJsonAsync("/api/schedule", Slot());
        var id = created.GetProperty("id").GetInt32();
        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/schedule/{id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.DeleteAsync($"/api/schedule/{id}")).StatusCode);
    }

    [Theory]
    [InlineData("10:00", "10:00")]
    [InlineData("10:00", "09:00")]
    public async Task End_must_be_after_start(string start, string end)
    {
        var response = await _client.PostAsJsonAsync("/api/schedule", Slot(start: start, end: end));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.JsonAsync();
        Assert.True(problem.GetProperty("errors").TryGetProperty("endTime", out _));
    }

    [Theory]
    [InlineData("9:00")]
    [InlineData("24:00")]
    [InlineData("09:60")]
    [InlineData("9am")]
    [InlineData("")]
    public async Task Times_must_be_HH_mm(string bad)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/schedule", Slot(start: bad, end: "23:00"))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/schedule", Slot(start: "08:00", end: bad))).StatusCode);
    }

    [Theory]
    [InlineData(-1)]
    [InlineData(7)]
    public async Task Day_of_week_must_be_0_to_6(int day)
    {
        var response = await _client.PostAsJsonAsync("/api/schedule", Slot(day: day));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.JsonAsync();
        Assert.True(problem.GetProperty("errors").TryGetProperty("dayOfWeek", out _));
    }

    [Fact]
    public async Task Unknown_course_code_is_400()
    {
        var response = await _client.PostAsJsonAsync("/api/schedule", Slot("NOPE 9"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.JsonAsync();
        Assert.True(problem.GetProperty("errors").TryGetProperty("courseCode", out _));
    }

    [Theory]
    [InlineData("kind")]
    [InlineData("dayOfWeek")]
    public async Task Post_missing_required_field_is_400_keyed_by_field(string missing)
    {
        var body = new Dictionary<string, object?>
        {
            ["courseCode"] = "ARTS 1",
            ["dayOfWeek"] = 1,
            ["startTime"] = "09:00",
            ["endTime"] = "10:00",
            ["kind"] = "lecture",
        };
        body.Remove(missing);
        var response = await _client.PostAsJsonAsync("/api/schedule", body);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(missing, out _));
    }
}
