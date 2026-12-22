using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class SemesterTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private static object Slot(string? startDate = null, string? endDate = null, string courseCode = "CMSC 141")
        => new { courseCode, dayOfWeek = 1, startTime = "09:00", endTime = "10:00", room = (string?)null, kind = "lecture", startDate, endDate };

    [Fact]
    public async Task Semester_starts_empty_and_can_be_set_and_cleared()
    {
        // Other tests in this class set the semester and xUnit does not promise an order, so start from a fresh database.
        await using var fresh = new ApiFactory();
        var client = fresh.CreateClient();

        var empty = await client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("startDate").ValueKind);
        Assert.Equal(JsonValueKind.Null, empty.GetProperty("endDate").ValueKind);

        var put = await client.PutAsJsonAsync("/api/semester", new { startDate = "2026-01-26", endDate = "2026-05-29" });
        Assert.Equal(HttpStatusCode.OK, put.StatusCode);
        var saved = await client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal("2026-01-26", saved.GetProperty("startDate").GetString());
        Assert.Equal("2026-05-29", saved.GetProperty("endDate").GetString());

        await client.PutAsJsonAsync("/api/semester", new { startDate = (string?)null, endDate = (string?)null });
        var cleared = await client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal(JsonValueKind.Null, cleared.GetProperty("endDate").ValueKind);
    }

    [Fact]
    public async Task Semester_that_ends_before_it_starts_is_rejected()
    {
        var put = await _client.PutAsJsonAsync("/api/semester", new { startDate = "2026-05-29", endDate = "2026-01-26" });
        Assert.Equal(HttpStatusCode.BadRequest, put.StatusCode);
        Assert.True((await put.JsonAsync()).GetProperty("errors").TryGetProperty("endDate", out _));
    }

    [Fact]
    public async Task A_class_can_have_its_own_first_and_last_date()
    {
        var slot = await _client.PostJsonAsync("/api/schedule", Slot("2026-02-02", "2026-04-27"));
        Assert.Equal("2026-02-02", slot.GetProperty("startDate").GetString());
        Assert.Equal("2026-04-27", slot.GetProperty("endDate").GetString());

        var plain = await _client.PostJsonAsync("/api/schedule", Slot());
        Assert.Equal(JsonValueKind.Null, plain.GetProperty("startDate").ValueKind);
        Assert.Equal(JsonValueKind.Null, plain.GetProperty("endDate").ValueKind);

        var id = slot.GetProperty("id").GetInt32();
        var put = await _client.PutAsJsonAsync($"/api/schedule/{id}", Slot(null, "2026-03-30"));
        var edited = await put.JsonAsync();
        Assert.Equal(JsonValueKind.Null, edited.GetProperty("startDate").ValueKind);
        Assert.Equal("2026-03-30", edited.GetProperty("endDate").GetString());
    }

    [Fact]
    public async Task A_class_whose_last_date_is_before_its_first_is_rejected()
    {
        var response = await _client.PostAsJsonAsync("/api/schedule", Slot("2026-04-27", "2026-02-02"));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("endDate", out _));
    }

    [Fact]
    public async Task Export_and_restore_keep_the_semester_and_class_dates()
    {
        await _client.PutAsJsonAsync("/api/semester", new { startDate = "2026-01-26", endDate = "2026-05-29" });
        var slot = await _client.PostJsonAsync("/api/schedule", Slot(endDate: "2026-04-27", courseCode: "CMSC 127"));

        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        Assert.Equal("2026-05-29", export.GetProperty("semester").GetProperty("endDate").GetString());

        // Clear the semester, then restore: it comes back from the file.
        await _client.PutAsJsonAsync("/api/semester", new { startDate = (string?)null, endDate = (string?)null });
        var restore = await _client.PostAsJsonAsync("/api/restore", export);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);

        var semester = await _client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal("2026-01-26", semester.GetProperty("startDate").GetString());
        var all = await _client.GetFromJsonAsync<JsonElement>("/api/schedule");
        var back = all.EnumerateArray().Single(s => s.GetProperty("id").GetInt32() == slot.GetProperty("id").GetInt32());
        Assert.Equal("2026-04-27", back.GetProperty("endDate").GetString());
    }

    [Fact]
    public async Task A_restore_file_without_a_semester_keeps_the_current_one()
    {
        await _client.PutAsJsonAsync("/api/semester", new { startDate = "2026-01-26", endDate = "2026-05-29" });
        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        var withoutSemester = JsonSerializer.SerializeToNode(export)!.AsObject();
        withoutSemester.Remove("semester");

        var restore = await _client.PostAsJsonAsync("/api/restore", withoutSemester);
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);
        var semester = await _client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal("2026-01-26", semester.GetProperty("startDate").GetString());
        Assert.Equal("2026-05-29", semester.GetProperty("endDate").GetString());

        // A semester that is in the file but empty still clears the dates.
        withoutSemester["semester"] = JsonSerializer.SerializeToNode(new { startDate = (string?)null, endDate = (string?)null });
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/restore", withoutSemester)).StatusCode);
        semester = await _client.GetFromJsonAsync<JsonElement>("/api/semester");
        Assert.Equal(JsonValueKind.Null, semester.GetProperty("startDate").ValueKind);
    }

    [Fact]
    public async Task A_restore_file_with_backwards_dates_is_rejected()
    {
        var export = await _client.GetFromJsonAsync<JsonElement>("/api/export");
        var file = JsonSerializer.SerializeToNode(export)!.AsObject();
        file["semester"] = JsonSerializer.SerializeToNode(new { startDate = "2026-05-29", endDate = "2026-01-26" });

        var restore = await _client.PostAsJsonAsync("/api/restore/preview", file);
        Assert.Equal(HttpStatusCode.BadRequest, restore.StatusCode);
    }
}
