using System.Net;
using System.Text.RegularExpressions;

namespace Noxyn.Api.Tests;

public class ExportTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Fact]
    public async Task Export_returns_everything_as_a_downloadable_json_file()
    {
        await _client.PostJsonAsync("/api/tasks", new { title = "export me", type = "other", priority = "low" });
        await _client.PostJsonAsync("/api/schedule", new { courseCode = "ARTS 1", dayOfWeek = 2, startTime = "09:00", endTime = "10:30", room = (string?)null, kind = "lecture" });
        await _client.PostJsonAsync("/api/notes", new { courseCode = "ARTS 1", title = "export note", body = "full **body**", tags = new[] { "t" } });

        var response = await _client.GetAsync("/api/export");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var disposition = response.Content.Headers.ContentDisposition!;
        Assert.Equal("attachment", disposition.DispositionType);
        Assert.Matches(new Regex(@"^noxyn-export-\d{4}-\d{2}-\d{2}\.json$"), disposition.FileName!.Trim('"'));

        var export = await response.JsonAsync();
        Assert.Equal(8, export.GetProperty("courses").GetArrayLength());
        Assert.Equal("export me", export.GetProperty("tasks")[0].GetProperty("title").GetString());
        Assert.Equal(2, export.GetProperty("schedule")[0].GetProperty("dayOfWeek").GetInt32());
        Assert.Equal("full **body**", export.GetProperty("notes")[0].GetProperty("body").GetString());

        // Every Dojo table is exported (M7).
        foreach (var table in new[] { "dojoItems", "dojoDays", "dojoDayItems", "dojoCheckIns", "dojoSettings", "dojoDeadLinks", "careerItems", "careerProgress" })
        {
            Assert.Equal(System.Text.Json.JsonValueKind.Array, export.GetProperty(table).ValueKind);
        }
    }
}
