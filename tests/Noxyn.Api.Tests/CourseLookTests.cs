using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

public class CourseLookTests
{
    private static async Task<JsonElement> CourseAsync(HttpClient client, string code)
        => (await client.GetFromJsonAsync<JsonElement>("/api/courses")).EnumerateArray().Single(c => c.GetProperty("code").GetString() == code);

    private static Task<HttpResponseMessage> Patch(HttpClient client, string code, object body)
        => client.PatchAsJsonAsync($"/api/courses/{Uri.EscapeDataString(code)}", body);

    [Fact]
    public async Task A_course_mark_and_colour_can_be_set_and_reset()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        Assert.Equal(JsonValueKind.Null, (await CourseAsync(client, "CMSC 141")).GetProperty("mark").ValueKind);

        var response = await Patch(client, "CMSC 141", new { mark = "flask", color = "#A1B2C3", title = "Renamed", units = 9 });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var course = await CourseAsync(client, "CMSC 141");
        Assert.Equal("flask", course.GetProperty("mark").GetString());
        Assert.Equal("#a1b2c3", course.GetProperty("color").GetString());
        Assert.Equal("Introduction to the Theory of Computation", course.GetProperty("title").GetString());
        Assert.Equal(3, course.GetProperty("units").GetInt32());

        await Patch(client, "CMSC 141", new { mark = (string?)null, color = (string?)null });
        var reset = await CourseAsync(client, "CMSC 141");
        Assert.Equal(JsonValueKind.Null, reset.GetProperty("mark").ValueKind);
        Assert.Equal(JsonValueKind.Null, reset.GetProperty("color").ValueKind);
    }

    [Theory]
    [InlineData("nope", null, "mark")]
    [InlineData("logo", null, "mark")]
    [InlineData(null, "red", "color")]
    [InlineData(null, "#abc", "color")]
    [InlineData(null, "#12345g", "color")]
    [InlineData(null, "#123456\n", "color")]
    public async Task A_bad_mark_or_colour_is_rejected(string? mark, string? color, string field)
    {
        using var factory = new ApiFactory();
        var response = await Patch(factory.CreateClient(), "CMSC 141", new { mark, color });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty(field, out _));
    }

    [Fact]
    public async Task Unknown_courses_are_404_and_dojo_cannot_be_edited()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        Assert.Equal(HttpStatusCode.NotFound, (await Patch(client, "CMSC 999", new { mark = "book" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Patch(client, "DOJO", new { mark = "book" })).StatusCode);
        Assert.Equal(JsonValueKind.Null, (await CourseAsync(client, "DOJO")).GetProperty("mark").ValueKind);
    }

    [Fact]
    public async Task Export_and_restore_keep_the_look_and_old_files_still_restore()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        await Patch(client, "PE 2", new { mark = "heart", color = "#ff0000" });
        var export = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        await Patch(client, "PE 2", new { mark = "star" });

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var course = await CourseAsync(client, "PE 2");
        Assert.Equal("heart", course.GetProperty("mark").GetString());
        Assert.Equal("#ff0000", course.GetProperty("color").GetString());

        var courses = export["courses"]!.AsArray();
        foreach (var c in courses)
        {
            c!.AsObject().Remove("mark");
            c.AsObject().Remove("color");
        }

        // A file from before these fields has no keys: the current look stays.
        await Patch(client, "PE 2", new { mark = "star", color = "#00ff00" });
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var kept = await CourseAsync(client, "PE 2");
        Assert.Equal("star", kept.GetProperty("mark").GetString());
        Assert.Equal("#00ff00", kept.GetProperty("color").GetString());

        // Present values set, present nulls reset, and each key counts on its own.
        var pe = courses.Single(c => c!["code"]!.GetValue<string>() == "PE 2")!.AsObject();
        pe["mark"] = "cup";
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var set = await CourseAsync(client, "PE 2");
        Assert.Equal("cup", set.GetProperty("mark").GetString());
        Assert.Equal("#00ff00", set.GetProperty("color").GetString());

        pe["mark"] = null;
        pe["color"] = null;
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        var reset = await CourseAsync(client, "PE 2");
        Assert.Equal(JsonValueKind.Null, reset.GetProperty("mark").ValueKind);
        Assert.Equal(JsonValueKind.Null, reset.GetProperty("color").ValueKind);
    }

    [Fact]
    public async Task Restore_skips_the_look_of_the_dojo_course()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        var file = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        var dojo = file["courses"]!.AsArray().Single(c => c!["code"]!.GetValue<string>() == "DOJO")!.AsObject();
        dojo["mark"] = "book";
        dojo["color"] = "#123456";

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", file)).StatusCode);
        var course = await CourseAsync(client, "DOJO");
        Assert.Equal(JsonValueKind.Null, course.GetProperty("mark").ValueKind);
        Assert.Equal(JsonValueKind.Null, course.GetProperty("color").ValueKind);
    }

    [Theory]
    [InlineData("mark", "nope")]
    [InlineData("color", "blue")]
    public async Task A_restore_file_with_a_bad_look_is_rejected(string field, string value)
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        var file = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        file["courses"]![0]![field] = value;

        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/restore/preview", file)).StatusCode);
    }
}
