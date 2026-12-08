using Microsoft.AspNetCore.Mvc.Testing;

namespace Noxyn.Api.Tests;

public class SmokeTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public void Host_starts()
    {
        using var client = factory.CreateClient();
        Assert.NotNull(client);
    }
}
