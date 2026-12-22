using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

public class SemesterNameTests
{
    private static async Task<JsonElement> PutName(HttpClient client, string? name)
        => await (await client.PutAsJsonAsync("/api/semester", new { startDate = "2026-01-26", endDate = "2026-05-29", name })).JsonAsync();

    private static async Task<string?> NameAsync(HttpClient client)
        => (await client.GetFromJsonAsync<JsonElement>("/api/semester")).GetProperty("name").GetString();

    [Fact]
    public async Task The_name_is_trimmed_and_an_empty_one_is_null()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        Assert.Null(await NameAsync(client));

        Assert.Equal("2nd Sem", (await PutName(client, "  2nd Sem ")).GetProperty("name").GetString());
        Assert.Equal("2nd Sem", await NameAsync(client));

        Assert.Equal(JsonValueKind.Null, (await PutName(client, "   ")).GetProperty("name").ValueKind);
        Assert.Null(await NameAsync(client));
    }

    [Fact]
    public async Task A_name_over_80_characters_is_rejected()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        Assert.Equal(new string('a', 80), (await PutName(client, new string('a', 80))).GetProperty("name").GetString());

        var response = await client.PutAsJsonAsync("/api/semester", new { name = new string('a', 81) });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.True((await response.JsonAsync()).GetProperty("errors").TryGetProperty("name", out _));
    }

    [Fact]
    public async Task Export_and_restore_keep_the_name_and_old_files_still_restore()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        await PutName(client, "2nd Sem");
        var export = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        await PutName(client, null);

        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal("2nd Sem", await NameAsync(client));

        // A file from before the name has no key: the current name stays, with or without a semester object.
        await PutName(client, "Current");
        export["semester"]!.AsObject().Remove("name");
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal("Current", await NameAsync(client));

        var older = export.DeepClone().AsObject();
        older.Remove("semester");
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", older)).StatusCode);
        Assert.Equal("Current", await NameAsync(client));

        export["semester"]!["name"] = "  From file ";
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Equal("From file", await NameAsync(client));

        export["semester"]!["name"] = null;
        Assert.Equal(HttpStatusCode.OK, (await client.PostAsJsonAsync("/api/restore", export)).StatusCode);
        Assert.Null(await NameAsync(client));

        export["semester"]!["name"] = new string('a', 81);
        Assert.Equal(HttpStatusCode.BadRequest, (await client.PostAsJsonAsync("/api/restore/preview", export)).StatusCode);
    }
}
