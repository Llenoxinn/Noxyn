using System.Net;
using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class CourseTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Get_courses_returns_the_seven_courses_in_readme_order_then_dojo()
    {
        var response = await factory.CreateClient().GetAsync("/api/courses");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var courses = (await response.JsonAsync()).EnumerateArray().ToList();
        Assert.Equal(
            ["ARTS 1", "MATH 10", "CMSC 106", "CMSC 127", "CMSC 133", "CMSC 141", "PE 2", "DOJO"],
            courses.Select(c => c.GetProperty("code").GetString()));

        var first = courses[0];
        Assert.Equal("Critical Perspectives in the Arts", first.GetProperty("title").GetString());
        Assert.Equal("GE", first.GetProperty("type").GetString());
        Assert.Equal(3, first.GetProperty("units").GetInt32());
        Assert.True(first.GetProperty("credited").GetBoolean());
        Assert.Equal("Major", courses[2].GetProperty("type").GetString());
        Assert.Equal("Practice", courses[7].GetProperty("type").GetString());
    }

    [Fact]
    public async Task Pe2_has_two_uncredited_units()
    {
        var courses = (await factory.CreateClient().GetFromJsonAsync<JsonElement>("/api/courses")).EnumerateArray().ToList();
        var pe = courses.Single(c => c.GetProperty("code").GetString() == "PE 2");
        Assert.Equal("PE", pe.GetProperty("type").GetString());
        Assert.Equal(2, pe.GetProperty("units").GetInt32());
        Assert.False(pe.GetProperty("credited").GetBoolean());
    }
}
