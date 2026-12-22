using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Noxyn.Api.Tests;

/// <summary>Restore brings back Dojo and Career the same way it brings back tasks and notes.</summary>
public class DojoRestoreTests
{
    private static StringContent Json(string json) => new(json, Encoding.UTF8, "application/json");

    /// <summary>A frozen day, a check-in promoted to a note, a dead link, changed settings and Career progress.</summary>
    private static async Task<int> SeedDojoAsync(HttpClient client)
    {
        await client.PostJsonAsync("/api/dojo/today", new { mode = "solve" });
        var checkIn = await client.PostJsonAsync("/api/dojo/checkins", new { itemId = "natas-0", status = "attempted", learned = "Comments leak secrets.", stuck = "Missed it.", minutes = 15 });
        var checkInId = checkIn.GetProperty("id").GetInt32();
        await client.PostJsonAsync($"/api/dojo/checkins/{checkInId}/promote", new { });
        await client.PostAsync("/api/dojo/items/natas-0/dead-link", null);
        var settings = await (await client.GetAsync("/api/dojo/settings")).JsonAsync();
        (await client.PutAsJsonAsync("/api/dojo/settings", new { challengeCount = 3, weekdayMap = settings.GetProperty("weekdayMap"), setup = new[] { "linux" } })).EnsureSuccessStatusCode();
        (await client.PutAsJsonAsync("/api/dojo/career/items/portswigger-bscp/progress", new { status = "planned" })).EnsureSuccessStatusCode();
        return checkInId;
    }

    [Fact]
    public async Task Export_with_dojo_and_career_restores_into_an_empty_database_unchanged()
    {
        using var source = new DojoFactory();
        var sourceClient = source.CreateClient();
        await SeedDojoAsync(sourceClient);
        var file = await sourceClient.GetStringAsync("/api/export");

        using var target = new DojoFactory();
        var targetClient = target.CreateClient();
        var response = await targetClient.PostAsync("/api/restore", Json(file));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        Assert.Equal(file, await targetClient.GetStringAsync("/api/export"));
    }

    [Fact]
    public async Task Restore_replaces_dojo_and_career_that_were_there()
    {
        using var empty = new DojoFactory();
        var file = await empty.CreateClient().GetStringAsync("/api/export");

        using var target = new DojoFactory();
        var client = target.CreateClient();
        await SeedDojoAsync(client);

        (await client.PostAsync("/api/restore", Json(file))).EnsureSuccessStatusCode();

        var export = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        Assert.Empty(export["dojoCheckIns"]!.AsArray());
        Assert.Empty(export["dojoDays"]!.AsArray());
        Assert.Empty(export["dojoDeadLinks"]!.AsArray());
        Assert.Empty(export["careerProgress"]!.AsArray());
        Assert.Equal(2, export["dojoSettings"]![0]!["challengeCount"]!.GetValue<int>());
    }

    [Fact]
    public async Task An_export_from_before_dojo_keeps_dojo_and_the_check_in_note_link()
    {
        using var target = new DojoFactory();
        var client = target.CreateClient();
        await SeedDojoAsync(client);
        var export = JsonNode.Parse(await client.GetStringAsync("/api/export"))!.AsObject();
        foreach (var key in new[] { "dojoItems", "dojoDays", "dojoDayItems", "dojoCheckIns", "dojoSettings", "dojoDeadLinks", "careerItems", "careerProgress" })
        {
            export.Remove(key);
        }

        (await client.PostAsync("/api/restore", Json(export.ToJsonString()))).EnsureSuccessStatusCode();

        var after = JsonNode.Parse(await client.GetStringAsync("/api/export"))!;
        var checkIn = Assert.Single(after["dojoCheckIns"]!.AsArray())!;
        var noteId = checkIn["noteId"]!.GetValue<int>();
        Assert.Contains(after["notes"]!.AsArray(), n => n!["id"]!.GetValue<int>() == noteId);
        Assert.Single(after["careerProgress"]!.AsArray());
        Assert.Equal(3, after["dojoSettings"]![0]!["challengeCount"]!.GetValue<int>());
    }

    [Fact]
    public async Task Preview_counts_dojo_check_ins_and_career_progress()
    {
        using var source = new DojoFactory();
        var sourceClient = source.CreateClient();
        await SeedDojoAsync(sourceClient);
        var file = await sourceClient.GetStringAsync("/api/export");

        var response = await sourceClient.PostAsync("/api/restore/preview", Json(file));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var counts = await response.JsonAsync();
        Assert.Equal(1, counts.GetProperty("dojoCheckIns").GetInt32());
        Assert.Equal(1, counts.GetProperty("careerProgress").GetInt32());
    }

    [Fact]
    public async Task A_check_in_for_an_unknown_challenge_is_refused_and_nothing_changes()
    {
        using var target = new DojoFactory();
        var client = target.CreateClient();
        await SeedDojoAsync(client);
        var before = await client.GetStringAsync("/api/export");
        var file = JsonNode.Parse(before)!.AsObject();
        file["dojoCheckIns"]![0]!["itemId"] = "no-such-challenge";

        var response = await client.PostAsync("/api/restore", Json(file.ToJsonString()));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Contains("no-such-challenge", body.GetRawText());

        Assert.Equal(before, await client.GetStringAsync("/api/export"));
    }
}
