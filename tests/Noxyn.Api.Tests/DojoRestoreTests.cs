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

    /// <summary>Restores a changed copy of the target's own export and expects it refused with a message containing <paramref name="says"/>.</summary>
    private static async Task RefusedAsync(Action<JsonObject> change, string says)
    {
        using var target = new DojoFactory();
        var client = target.CreateClient();
        await SeedDojoAsync(client);
        var before = await client.GetStringAsync("/api/export");
        var file = JsonNode.Parse(before)!.AsObject();
        change(file);

        var preview = await client.PostAsync("/api/restore/preview", Json(file.ToJsonString()));
        Assert.Equal(HttpStatusCode.BadRequest, preview.StatusCode);
        var response = await client.PostAsync("/api/restore", Json(file.ToJsonString()));
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(says, await response.Content.ReadAsStringAsync());
        Assert.Equal(before, await client.GetStringAsync("/api/export"));
    }

    [Fact]
    public Task An_incomplete_dojo_part_is_refused() => RefusedAsync(f => f.Remove("careerProgress"), "Dojo part is incomplete");

    [Fact]
    public Task A_bad_check_in_date_is_refused() => RefusedAsync(f => f["dojoCheckIns"]![0]!["date"] = "14/12/2026", "has the date '14/12/2026'");

    [Fact]
    public Task A_bad_day_date_is_refused() => RefusedAsync(f => f["dojoDays"]![0]!["date"] = "someday", "has the date 'someday'");

    [Fact]
    public Task A_bad_check_in_status_is_refused() => RefusedAsync(f => f["dojoCheckIns"]![0]!["status"] = "maybe", "the status 'maybe'");

    [Fact]
    public Task A_bad_career_status_is_refused() => RefusedAsync(f => f["careerProgress"]![0]!["status"] = "done", "the status 'done'");

    [Fact]
    public Task A_bad_career_date_is_refused() => RefusedAsync(f => f["careerProgress"]![0]!["startedOn"] = "soon", "has the date 'soon'");

    [Fact]
    public Task A_challenge_count_outside_1_to_5_is_refused() => RefusedAsync(f => f["dojoSettings"]![0]!["challengeCount"] = 9, "between 1 and 5");

    [Fact]
    public Task A_week_plan_without_7_valid_days_is_refused() => RefusedAsync(f => f["dojoSettings"]![0]!["weekdayMap"] = new JsonArray("web", "crypto"), "weekday map");

    [Fact]
    public Task Two_sets_of_settings_are_refused() => RefusedAsync(f => f["dojoSettings"]!.AsArray().Add(f["dojoSettings"]![0]!.DeepClone()), "only one set");

    [Fact]
    public Task Two_days_on_one_date_are_refused() => RefusedAsync(f => f["dojoDays"]!.AsArray().Add(new JsonObject { ["id"] = 99, ["date"] = f["dojoDays"]![0]!["date"]!.GetValue<string>(), ["mode"] = "solve", ["category"] = "web", ["rerollUsed"] = false, ["createdAt"] = "2026-12-14T00:00:00Z", ["items"] = new JsonArray() }), "Dojo day dates must be filled in and unique");

    [Fact]
    public Task A_null_entry_is_refused() => RefusedAsync(f => f["dojoCheckIns"]!.AsArray().Add(null), "must not contain empty (null) items");

    [Fact]
    public async Task Restore_removes_an_own_item_the_file_lacks_and_leaves_catalog_items_as_the_catalog_has_them()
    {
        using var target = new DojoFactory();
        var client = target.CreateClient();
        var file = JsonNode.Parse(await client.GetStringAsync("/api/export"))!.AsObject();
        var natas = file["dojoItems"]!.AsArray().Single(i => i!["id"]!.GetValue<string>() == "natas-0")!;
        var title = natas["title"]!.GetValue<string>();
        natas["title"] = "Changed in the file";
        await client.PostJsonAsync("/api/dojo/items", new { kind = "challenge", category = "web", platform = "mine", title = "My lab", url = "https://example.com/lab", difficulty = 2, estMinutes = 30, requires = Array.Empty<string>(), learn = "IDOR by changing the id.", warnings = Array.Empty<string>(), pairs = Array.Empty<string>() });

        (await client.PostAsync("/api/restore", Json(file.ToJsonString()))).EnsureSuccessStatusCode();

        var items = JsonNode.Parse(await client.GetStringAsync("/api/export"))!["dojoItems"]!.AsArray();
        Assert.DoesNotContain(items, i => i!["source"]!.GetValue<string>() == "user");
        Assert.Equal(title, items.Single(i => i!["id"]!.GetValue<string>() == "natas-0")!["title"]!.GetValue<string>());
    }
}
