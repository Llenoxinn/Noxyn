using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

public sealed class FileRestoreTests : IDisposable
{
    private readonly FilesFactory _source = new();
    private readonly FilesFactory _target = new();

    public void Dispose()
    {
        _source.Dispose();
        _target.Dispose();
    }

    private static StringContent Json(string json) => new(json, Encoding.UTF8, "application/json");

    private static async Task<int> AddAsync(HttpClient client)
    {
        var content = new ByteArrayContent(Encoding.ASCII.GetBytes("%PDF-1.4"));
        content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        var response = await client.PostAsync("/api/files?courseCode=CMSC%20141&name=a.pdf&week=2", content);
        var id = (await response.JsonAsync()).GetProperty("id").GetInt32();
        await client.PostJsonAsync($"/api/files/{id}/highlights", new { page = 1, text = "x", position = new[] { 0.1, 0.2, 0.3, 0.02 } });
        return id;
    }

    [Fact]
    public async Task Files_and_highlights_are_exported_and_restored_and_the_counts_say_the_copies_are_not_there()
    {
        var source = _source.CreateClient();
        await AddAsync(source);
        var file = await source.GetStringAsync("/api/export");
        var target = _target.CreateClient();

        var preview = await (await target.PostAsync("/api/restore/preview", Json(file))).JsonAsync();
        var restored = await target.PostAsync("/api/restore", Json(file));

        Assert.Equal(HttpStatusCode.OK, restored.StatusCode);
        Assert.Equal(1, preview.GetProperty("files").GetInt32());
        Assert.Equal(1, preview.GetProperty("highlights").GetInt32());
        Assert.Equal(1, preview.GetProperty("filesWithoutCopy").GetInt32());
        Assert.Equal(file, await target.GetStringAsync("/api/export"));
        var list = await target.GetFromJsonAsync<JsonElement>("/api/files");
        Assert.True(list[0].GetProperty("missing").GetBoolean());
    }

    [Fact]
    public async Task An_export_from_before_files_restores_and_keeps_the_current_ones()
    {
        var target = _target.CreateClient();
        await AddAsync(target);
        var old = """{"courses":[],"tasks":[],"schedule":[],"notes":[],"reviewCards":[],"focus":[]}""";

        var response = await target.PostAsync("/api/restore", Json(old));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(JsonValueKind.Null, (await response.JsonAsync()).GetProperty("restored").GetProperty("files").ValueKind);
        Assert.Equal(1, (await target.GetFromJsonAsync<JsonElement>("/api/files")).GetArrayLength());
    }

    [Theory]
    [InlineData("storedName", "..\\\\..\\\\noxyn.db")]
    [InlineData("storedName", "C:\\\\Windows\\\\System32\\\\calc.exe")]
    [InlineData("storedName", "0123456789abcdef0123456789abcdef.exe")]
    [InlineData("kind", "exe")]
    [InlineData("courseCode", "CMSC 999")]
    public async Task A_file_row_that_could_point_outside_the_files_folder_is_refused(string field, string value)
    {
        var source = _source.CreateClient();
        await AddAsync(source);
        var export = JsonNode.Parse(await source.GetStringAsync("/api/export"))!;
        export["files"]![0]![field] = JsonNode.Parse($"\"{value}\"");
        var target = _target.CreateClient();

        var response = await target.PostAsync("/api/restore", Json(export.ToJsonString()));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(0, (await target.GetFromJsonAsync<JsonElement>("/api/files")).GetArrayLength());
    }
}
