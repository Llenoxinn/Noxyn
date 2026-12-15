using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Tests;

public class TaskRestoreTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private async Task<int> NewTask(string title)
        => (await _client.PostJsonAsync("/api/tasks", new { title, details = "keep me", type = "other", priority = "low" })).GetProperty("id").GetInt32();

    private async Task<bool> Listed(int id)
        => (await _client.GetFromJsonAsync<JsonElement>("/api/tasks")).EnumerateArray().Any(t => t.GetProperty("id").GetInt32() == id);

    [Fact]
    public async Task Deleted_task_is_hidden_everywhere_and_restore_brings_back_the_same_id()
    {
        var id = await NewTask("drop me");
        await _client.DeleteAsync($"/api/tasks/{id}");

        Assert.False(await Listed(id));
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PatchAsJsonAsync($"/api/tasks/{id}/complete", new { completed = true })).StatusCode);
        var export = await (await _client.GetAsync("/api/export")).JsonAsync();
        Assert.DoesNotContain(export.GetProperty("tasks").EnumerateArray(), t => t.GetProperty("id").GetInt32() == id);

        var restored = await _client.PostJsonAsync($"/api/tasks/{id}/restore", new { }, HttpStatusCode.OK);
        Assert.Equal(id, restored.GetProperty("id").GetInt32());
        Assert.Equal("keep me", restored.GetProperty("details").GetString());
        Assert.False(restored.TryGetProperty("deletedAt", out _));
        Assert.True(await Listed(id));
    }

    [Fact]
    public async Task Restore_of_an_unknown_id_is_404()
        => Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsync("/api/tasks/99999/restore", null)).StatusCode);

    [Fact]
    public async Task Purge_removes_only_tasks_deleted_more_than_30_days_ago()
    {
        var (old, recent, live) = (await NewTask("old"), await NewTask("recent"), await NewTask("live"));
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
        var now = DateTime.UtcNow;
        (await db.Tasks.SingleAsync(t => t.Id == old)).DeletedAt = now.AddDays(-31);
        (await db.Tasks.SingleAsync(t => t.Id == recent)).DeletedAt = now.AddDays(-29);
        await db.SaveChangesAsync();

        await TaskEndpoints.PurgeDeletedAsync(db, now);

        var left = await db.Tasks.IgnoreQueryFilters().AsNoTracking().Select(t => t.Id).ToListAsync();
        Assert.DoesNotContain(old, left);
        Assert.Contains(recent, left);
        Assert.Contains(live, left);
    }
}
