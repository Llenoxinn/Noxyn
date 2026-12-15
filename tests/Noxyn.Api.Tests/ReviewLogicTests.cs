using System.Text.Json;
using Noxyn.Api.Review;

namespace Noxyn.Api.Tests;

public class ReviewLogicTests
{
    private record Case(string Name, string Input, List<ParsedCard> Expected);

    private static string FixturePath()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !File.Exists(Path.Combine(dir.FullName, "tests", "fixtures", "cards.json")))
        {
            dir = dir.Parent;
        }

        return Path.Combine(dir!.FullName, "tests", "fixtures", "cards.json");
    }

    public static IEnumerable<object[]> SharedCases()
    {
        var cases = JsonSerializer.Deserialize<List<Case>>(File.ReadAllText(FixturePath()), new JsonSerializerOptions(JsonSerializerDefaults.Web))!;
        return cases.Select(c => new object[] { c.Name, c.Input, c.Expected });
    }

    [Theory]
    [MemberData(nameof(SharedCases))]
    public void Parser_matches_the_shared_cases(string name, string input, List<ParsedCard> expected)
    {
        Assert.Equal(expected, CardParser.Parse(input));
        Assert.NotEmpty(name);
    }

    [Fact]
    public void Card_key_ignores_case_and_whitespace_but_not_note_or_wording()
    {
        var key = CardParser.CardKey(1, "What is  a DFA?");
        Assert.Equal(key, CardParser.CardKey(1, "  what is a dfa? "));
        Assert.NotEqual(key, CardParser.CardKey(2, "What is a DFA?"));
        Assert.NotEqual(key, CardParser.CardKey(1, "What is an NFA?"));
        Assert.NotEqual(CardParser.CardKey(1, "2x"), CardParser.CardKey(12, "x"));
        Assert.Matches("^[0-9a-f]{40}$", key);
    }

    private static readonly DateTime Now = new(2026, 12, 9, 4, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData(1, 2, 2)]
    [InlineData(2, 3, 4)]
    [InlineData(3, 4, 8)]
    [InlineData(4, 5, 16)]
    [InlineData(5, 5, 16)]
    public void Good_moves_up_a_box_capped_at_five(int box, int expectedBox, int expectedDays)
    {
        var (next, due) = Leitner.Review(box, good: true, Now);
        Assert.Equal(expectedBox, next);
        Assert.Equal(Now.AddDays(expectedDays), due);
    }

    [Theory]
    [InlineData(1)]
    [InlineData(4)]
    public void Again_returns_to_box_one_due_now(int box)
    {
        var (next, due) = Leitner.Review(box, good: false, Now);
        Assert.Equal(1, next);
        Assert.Equal(Now, due);
    }
}
