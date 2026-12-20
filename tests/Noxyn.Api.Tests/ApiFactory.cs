using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noxyn.Api.Data;

namespace Noxyn.Api.Tests;

/// <summary>Runs the real API against one in-memory SQLite database that lives as long as the test class.</summary>
public class ApiFactory : WebApplicationFactory<Program>
{
    private readonly SqliteConnection _connection = new("DataSource=:memory:");

    /// <summary>The test database, open for the factory's lifetime. Tests can prepare it before the API starts.</summary>
    public SqliteConnection Connection => _connection;

    /// <summary>A throwaway data folder, so tests never write backups into the owner's real one.</summary>
    public string DataDir { get; } = Path.Combine(Path.GetTempPath(), "noxyn-tests", Guid.NewGuid().ToString("N"));

    public ApiFactory()
    {
        _connection.Open();
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseSetting("Noxyn:DataDir", DataDir);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<NoxynDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<NoxynDbContext>>();
            services.AddDbContext<NoxynDbContext>(o => o.UseSqlite(_connection));
        });
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing)
        {
            _connection.Dispose();
            if (Directory.Exists(DataDir))
            {
                Directory.Delete(DataDir, recursive: true);
            }
        }
    }
}

public static class TestHelpers
{
    public static async Task<JsonElement> JsonAsync(this HttpResponseMessage response)
        => (await response.Content.ReadFromJsonAsync<JsonElement>()).Clone();

    public static async Task<JsonElement> PostJsonAsync(this HttpClient client, string url, object body, HttpStatusCode expected = HttpStatusCode.Created)
    {
        var response = await client.PostAsJsonAsync(url, body);
        Assert.Equal(expected, response.StatusCode);
        return await response.JsonAsync();
    }
}
