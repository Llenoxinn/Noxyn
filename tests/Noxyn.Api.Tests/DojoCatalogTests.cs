using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;
using Noxyn.Api.Dojo;

namespace Noxyn.Api.Tests;

/// <summary>The catalog rules from m7-dojo.md (Tests and Career), run against the real seed files.</summary>
public class DojoCatalogTests
{
    private static readonly List<DojoItem> Items = DojoCatalog.LoadItems();
    private static readonly List<CareerItem> Career = DojoCatalog.LoadCareer();

    [Fact]
    public void Catalog_loads_every_file()
    {
        Assert.True(Items.Count > 300);
        Assert.All(DojoVocab.Categories, c => Assert.Contains(Items, i => i.Category == c));
    }

    [Fact]
    public void Ids_are_unique() => Assert.Empty(Items.GroupBy(i => i.Id).Where(g => g.Count() > 1).Select(g => g.Key));

    [Fact]
    public void Enum_fields_hold_known_values()
    {
        Assert.All(Items, i =>
        {
            Assert.Contains(i.Kind, DojoVocab.Kinds);
            Assert.Contains(i.Category, DojoVocab.Categories);
            Assert.Contains(i.Verified, (string[])["verified", "manual"]);
            Assert.Equal("seed", i.Source);
            Assert.InRange(i.Difficulty, 1, 5);
            Assert.True(i.EstMinutes > 0, i.Id);
            Assert.All(i.Warnings, w => Assert.Contains(w, DojoVocab.Warnings));
        });
    }

    [Fact]
    public void Live_malware_items_require_the_vm()
        => Assert.Empty(Items.Where(i => i.Warnings.Contains("live-malware") && !i.Requires.Contains("vm")).Select(i => i.Id));

    [Fact]
    public void Every_lesson_pairs_with_challenges()
    {
        var challenges = Items.Where(i => i.Kind == "challenge").Select(i => i.Id).ToHashSet();
        Assert.All(Items.Where(i => i.Kind == "lesson"), l =>
        {
            Assert.NotEmpty(l.Pairs);
            Assert.All(l.Pairs, p => Assert.Contains(p, challenges));
        });
    }

    [Fact]
    public void Rungs_have_no_gaps_per_category_and_kind()
    {
        foreach (var group in Items.GroupBy(i => (i.Category, i.Kind)))
        {
            var rungs = group.Select(i => i.Rung).Order().ToList();
            if (group.Key.Kind == "setup")
            {
                Assert.All(rungs, r => Assert.Equal(0, r));
            }
            else
            {
                Assert.Equal(Enumerable.Range(1, rungs.Count), rungs);
            }
        }
    }

    [Fact]
    public void Every_tool_requirement_has_a_setup_item()
    {
        var ids = Items.Select(i => i.Id).ToHashSet();
        var missing = Items.SelectMany(i => i.Requires)
            .Where(r => !r.StartsWith("account:") && r != "ssh")
            .Distinct()
            .Where(r => !ids.Contains($"setup-{r}"));
        Assert.Empty(missing);
    }

    [Fact]
    public void Career_items_are_valid()
    {
        Assert.True(Career.Count > 40);
        Assert.DoesNotContain(Career.GroupBy(i => i.Id), g => g.Count() > 1);
        Assert.DoesNotContain(Career.GroupBy(i => i.Url), g => g.Count() > 1);
        Assert.All(Career, c =>
        {
            Assert.Contains(c.Kind, DojoVocab.CareerKinds);
            Assert.Contains(c.Track, DojoVocab.Tracks);
            Assert.Contains(c.Level, DojoVocab.Levels);
            Assert.Contains(c.Cost, DojoVocab.Costs);
            Assert.Contains(c.Credential, DojoVocab.Credentials);
            Assert.All(c.Dojo, d => Assert.Contains(d, DojoVocab.Categories));
        });
    }
}

public class DojoSeedTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Reseeding_is_idempotent_refreshes_seed_items_and_keeps_user_items()
    {
        _ = factory.CreateClient(); // startup migrates and seeds once
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
        var count = await db.DojoItems.CountAsync();

        var seeded = await db.DojoItems.FirstAsync(i => i.Source == "seed");
        seeded.Title = "stale";
        db.DojoItems.Add(new DojoItem { Id = "user-1", Kind = "challenge", Category = "web", Platform = "me", Title = "Mine", Url = "https://example.com", Learn = "x", Rung = 999 });
        await db.SaveChangesAsync();

        await DojoCatalog.SeedAsync(db);
        await DojoCatalog.SeedAsync(db);

        Assert.Equal(count + 1, await db.DojoItems.CountAsync());
        Assert.NotEqual("stale", (await db.DojoItems.AsNoTracking().FirstAsync(i => i.Id == seeded.Id)).Title);
        Assert.Equal("Mine", (await db.DojoItems.AsNoTracking().FirstAsync(i => i.Id == "user-1")).Title);
        Assert.Equal(1, await db.DojoSettings.CountAsync());
        Assert.Equal(DojoCatalog.LoadCareer().Count, await db.CareerItems.CountAsync());
    }
}
