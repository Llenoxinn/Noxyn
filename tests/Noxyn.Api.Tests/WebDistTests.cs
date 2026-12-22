using System.Net;
using Microsoft.AspNetCore.Hosting;

namespace Noxyn.Api.Tests;

/// <summary>The API with Noxyn:WebDist pointing at a fake built UI, as start.ps1 runs it.</summary>
public sealed class WebDistFactory : ApiFactory
{
    public string DistDir { get; } = Path.Combine(Path.GetTempPath(), "noxyn-tests", "dist-" + Guid.NewGuid().ToString("N"));

    public WebDistFactory()
    {
        Directory.CreateDirectory(Path.Combine(DistDir, "assets"));
        File.WriteAllText(Path.Combine(DistDir, "index.html"), "<!doctype html><title>Noxyn</title>");
        File.WriteAllText(Path.Combine(DistDir, "assets", "app.js"), "console.log('noxyn')");
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("Noxyn:WebDist", DistDir);
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        if (disposing && Directory.Exists(DistDir))
        {
            Directory.Delete(DistDir, recursive: true);
        }
    }
}

public class WebDistTests(WebDistFactory factory) : IClassFixture<WebDistFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    [Theory]
    [InlineData("/")]
    [InlineData("/notes/3")]
    [InlineData("/tools/regex-lab")]
    public async Task App_routes_get_the_index_page(string path)
    {
        var response = await _client.GetAsync(path);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("text/html", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("<title>Noxyn</title>", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Built_files_are_served()
    {
        var response = await _client.GetAsync("/assets/app.js");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("console.log('noxyn')", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Api_still_answers_and_unknown_api_paths_are_404()
    {
        Assert.Equal(HttpStatusCode.OK, (await _client.GetAsync("/api/courses")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/nope")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/api/notes/1/nope")).StatusCode);
    }

    [Fact]
    public async Task Missing_files_are_404_not_the_index_page()
    {
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync("/assets/missing.js")).StatusCode);
    }
}

public class NoWebDistTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Without_a_built_ui_the_api_serves_no_pages()
    {
        var response = await factory.CreateClient().GetAsync("/notes/3");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
