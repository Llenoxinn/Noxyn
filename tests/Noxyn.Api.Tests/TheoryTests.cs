using System.Net;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class TheoryTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private readonly HttpClient _client = factory.CreateClient();

    private Task<JsonElement> Compile(string? regex, HttpStatusCode expected = HttpStatusCode.OK)
        => _client.PostJsonAsync("/api/theory/regex/compile", new { regex }, expected);

    private static string Error(JsonElement problem, string field)
        => problem.GetProperty("errors").GetProperty(field)[0].GetString()!;

    [Fact]
    public async Task Compile_returns_the_alphabet()
    {
        var result = await Compile("(0|1)*01");
        Assert.Equal(["0", "1"], result.GetProperty("alphabet").EnumerateArray().Select(s => s.GetString()));
    }

    [Theory]
    [InlineData(null)]
    [InlineData(" ")]
    public async Task Compile_rejects_a_missing_regex(string? regex)
        => Assert.Equal("Enter a regex. Use ε for the empty string.", Error(await Compile(regex, HttpStatusCode.BadRequest), "regex"));
}
