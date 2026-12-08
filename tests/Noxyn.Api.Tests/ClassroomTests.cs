using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class ClassroomTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly string[] CourseCodes = ["ARTS 1", "MATH 10", "CMSC 106", "CMSC 127", "CMSC 133", "CMSC 141", "PE 2"];

    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Status_is_not_connected_sample_mode()
    {
        var status = await _client.GetFromJsonAsync<JsonElement>("/api/classroom/status");
        Assert.False(status.GetProperty("connected").GetBoolean());
        Assert.Equal("sample", status.GetProperty("mode").GetString());
    }

    [Fact]
    public async Task Coursework_is_realistic_sample_data()
    {
        var response = await _client.GetAsync("/api/classroom/coursework");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var items = (await response.JsonAsync()).EnumerateArray().ToList();

        Assert.True(items.Count >= 8);
        Assert.All(items, i =>
        {
            Assert.True(i.GetProperty("sample").GetBoolean());
            Assert.False(string.IsNullOrWhiteSpace(i.GetProperty("id").GetString()));
            Assert.False(string.IsNullOrWhiteSpace(i.GetProperty("title").GetString()));
            Assert.Contains(i.GetProperty("courseCode").GetString(), CourseCodes);
            Assert.Contains(i.GetProperty("state").GetString(), new[] { "assigned", "turned_in", "graded" });
            var due = i.GetProperty("dueAt");
            Assert.True(due.ValueKind == JsonValueKind.Null || due.GetString()!.EndsWith('Z'));
        });
        Assert.Equal(items.Count, items.Select(i => i.GetProperty("id").GetString()).Distinct().Count());
        Assert.Contains(items, i => i.GetProperty("state").GetString() == "turned_in");
    }

    [Fact]
    public async Task Announcements_are_sample_data()
    {
        var response = await _client.GetAsync("/api/classroom/announcements");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var items = (await response.JsonAsync()).EnumerateArray().ToList();

        Assert.True(items.Count >= 5);
        Assert.All(items, a =>
        {
            Assert.True(a.GetProperty("sample").GetBoolean());
            Assert.Contains(a.GetProperty("courseCode").GetString(), CourseCodes);
            Assert.False(string.IsNullOrWhiteSpace(a.GetProperty("text").GetString()));
            Assert.EndsWith("Z", a.GetProperty("postedAt").GetString());
        });
    }

    [Fact]
    public async Task Sample_coursework_is_never_saved_as_tasks()
    {
        await _client.GetAsync("/api/classroom/coursework");
        var tasks = await _client.GetFromJsonAsync<JsonElement>("/api/tasks");
        Assert.Equal(0, tasks.GetArrayLength());
    }
}
