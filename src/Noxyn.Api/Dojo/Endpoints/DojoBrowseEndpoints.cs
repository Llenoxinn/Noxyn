using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Dojo.Endpoints;

public record DojoItemInput(string? Kind, string? Category, string? Platform, string? Title, string? Url, int? Rung, int? Difficulty, int? EstMinutes,
    List<string>? Requires, string? Learn, List<string>? Warnings, string? WriteupUrl, List<string>? Pairs);

public record DojoItemView(DojoItem Item, bool Dead, string? Status);

public record DojoStatsView(int Streak, List<DojoRung> Rungs, List<DojoHeatDay> Heatmap, List<DojoPlatformCount> Platforms);

public record DojoTechnique(int CheckInId, string ItemId, string Title, string Platform, string Category, string Kind, string Url, string Text, string Date);

public record DojoSettingsInput(int? ChallengeCount, List<string>? WeekdayMap, List<string>? Setup);

/// <summary>A "My setup" entry: manual for accounts and ssh, otherwise ticked by its setup item.</summary>
public record DojoChecklistEntry(string Value, string? SetupItemId, bool Manual);

public record DojoSettingsView(int ChallengeCount, List<string> WeekdayMap, List<string> Setup, List<DojoChecklistEntry> Checklist);

public static partial class DojoEndpoints
{
    internal static readonly string[] WeekdayRules = ["stego-osint", "weakest", "review"];

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonSlug();

    private static void MapBrowse(RouteGroupBuilder group)
    {
        group.MapGet("/stats", async (NoxynDbContext db, TimeProvider clock) =>
        {
            var today = DojoClock.ManilaDate(clock.GetUtcNow());
            var items = await db.DojoItems.AsNoTracking().ToListAsync();
            var checkIns = await db.DojoCheckIns.AsNoTracking().ToListAsync();
            return new DojoStatsView(DojoStats.Streak(checkIns, today), DojoStats.Rungs(items, checkIns), DojoStats.Heatmap(checkIns, today), DojoStats.Platforms(items, checkIns));
        });

        group.MapGet("/techniques", async (NoxynDbContext db, string? q, string? category) =>
        {
            var items = await db.DojoItems.AsNoTracking().ToDictionaryAsync(i => i.Id);
            var lines = (await db.DojoCheckIns.AsNoTracking().Where(c => c.Status != "skipped" && c.Learned != null).ToListAsync())
                .Where(c => !string.IsNullOrWhiteSpace(c.Learned))
                .Select(c => (c, item: items[c.ItemId]));
            if (!string.IsNullOrEmpty(category))
            {
                lines = lines.Where(x => x.item.Category == category);
            }

            if (!string.IsNullOrWhiteSpace(q))
            {
                // In memory, like notes: SQLite's lower() only folds ASCII.
                var needle = q.Trim();
                lines = lines.Where(x => x.c.Learned!.Contains(needle, StringComparison.OrdinalIgnoreCase) || x.item.Title.Contains(needle, StringComparison.OrdinalIgnoreCase));
            }

            return lines.OrderByDescending(x => x.c.CreatedAt).ThenByDescending(x => x.c.Id)
                .Select(x => new DojoTechnique(x.c.Id, x.item.Id, x.item.Title, x.item.Platform, x.item.Category, x.item.Kind, x.item.Url, x.c.Learned!, x.c.Date));
        });

        group.MapGet("/items", async (NoxynDbContext db, string? category, string? kind, string? q, bool? dead) =>
        {
            var query = db.DojoItems.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(category))
            {
                query = query.Where(i => i.Category == category);
            }

            if (!string.IsNullOrEmpty(kind))
            {
                query = query.Where(i => i.Kind == kind);
            }

            var items = await query.ToListAsync();
            if (!string.IsNullOrWhiteSpace(q))
            {
                var needle = q.Trim();
                items = [.. items.Where(i => i.Title.Contains(needle, StringComparison.OrdinalIgnoreCase) || i.Learn.Contains(needle, StringComparison.OrdinalIgnoreCase) || i.Platform.Contains(needle, StringComparison.OrdinalIgnoreCase))];
            }

            var flagged = (await db.DojoDeadLinks.AsNoTracking().Select(d => d.ItemId).ToListAsync()).ToHashSet();
            if (dead is { } wanted)
            {
                items = [.. items.Where(i => flagged.Contains(i.Id) == wanted)];
            }

            var latest = DojoStats.Latest(await db.DojoCheckIns.AsNoTracking().ToListAsync());
            return items
                .OrderBy(i => Array.IndexOf(DojoVocab.Categories, i.Category)).ThenBy(i => Array.IndexOf(DojoVocab.Kinds, i.Kind)).ThenBy(i => i.Rung).ThenBy(i => i.Id, StringComparer.Ordinal)
                .Select(i => new DojoItemView(i, flagged.Contains(i.Id), latest.GetValueOrDefault(i.Id)?.Status));
        });

        group.MapPost("/items", async (DojoItemInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = await ValidateItemAsync(db, input, selfId: null);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var baseId = "user-" + NonSlug().Replace(input.Title!.Trim().ToLowerInvariant(), "-").Trim('-');
            if (baseId.Length > 60)
            {
                baseId = baseId[..60].TrimEnd('-');
            }

            var id = baseId;
            for (var n = 2; await db.DojoItems.AnyAsync(i => i.Id == id); n++)
            {
                id = $"{baseId}-{n}";
            }

            var rung = input.Rung ?? (await db.DojoItems.Where(i => i.Category == input.Category && i.Kind == input.Kind).MaxAsync(i => (int?)i.Rung) ?? 0) + 1;
            var item = new DojoItem
            {
                Id = id,
                Kind = input.Kind!,
                Category = input.Category!,
                Platform = "",
                Title = "",
                Url = "",
                Learn = "",
                Rung = input.Kind == "setup" ? 0 : rung,
                Verified = "manual",
                CheckedAt = DojoClock.Key(DojoClock.ManilaDate(clock.GetUtcNow())),
                Source = "user",
            };
            ApplyItem(item, input);
            db.DojoItems.Add(item);
            await db.SaveChangesAsync();
            return Results.Created($"/api/dojo/items/{item.Id}", item);
        });

        group.MapPut("/items/{id}", async (string id, DojoItemInput input, NoxynDbContext db) =>
        {
            var item = await db.DojoItems.FindAsync(id);
            if (item is null)
            {
                return Results.NotFound();
            }

            if (item.Source != "user")
            {
                return Conflict("Catalog items come from the seed files and are refreshed at startup. Add your own item instead.");
            }

            var v = await ValidateItemAsync(db, input, selfId: id);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            item.Kind = input.Kind!;
            item.Category = input.Category!;
            if (input.Rung is { } rung)
            {
                item.Rung = rung;
            }

            if (item.Kind == "setup")
            {
                item.Rung = 0;
            }

            ApplyItem(item, input);
            await db.SaveChangesAsync();
            return Results.Ok(item);
        });

        group.MapPost("/items/{id}/dead-link", async (string id, NoxynDbContext db, TimeProvider clock) =>
        {
            if (!await db.DojoItems.AnyAsync(i => i.Id == id))
            {
                return Results.NotFound();
            }

            if (!await db.DojoDeadLinks.AnyAsync(d => d.ItemId == id))
            {
                db.DojoDeadLinks.Add(new DojoDeadLink { ItemId = id, ReportedAt = clock.GetUtcNow().UtcDateTime });
                await db.SaveChangesAsync();
            }

            return Results.NoContent();
        });

        group.MapDelete("/items/{id}/dead-link", async (string id, NoxynDbContext db) =>
        {
            await db.DojoDeadLinks.Where(d => d.ItemId == id).ExecuteDeleteAsync();
            return Results.NoContent();
        });

        group.MapGet("/settings", async (NoxynDbContext db) => await SettingsViewAsync(db, await SettingsAsync(db)));

        group.MapPut("/settings", async (DojoSettingsInput input, NoxynDbContext db) =>
        {
            var v = new Validator();
            if (input.ChallengeCount is null or < 1 or > 5)
            {
                v.Add("challengeCount", "Challenges per day must be between 1 and 5.");
            }

            if (input.WeekdayMap is not { Count: 7 } map)
            {
                v.Add("weekdayMap", "The weekday map needs 7 entries, Monday first.");
            }
            else if (map.Any(e => !DojoVocab.Categories.Contains(e) && !WeekdayRules.Contains(e)))
            {
                v.Add("weekdayMap", $"Each day must be a category or one of: {string.Join(", ", WeekdayRules)}.");
            }

            var setup = CleanList(input.Setup);
            if (setup.Count > 100 || setup.Any(s => s.Length > 40))
            {
                v.Add("setup", "Setup values must be 40 characters or fewer, at most 100.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var settings = await SettingsAsync(db);
            settings.ChallengeCount = input.ChallengeCount!.Value;
            settings.WeekdayMap = [.. input.WeekdayMap!];
            // Omitted means unchanged: a stale form must not erase values ticked by setup check-ins.
            if (input.Setup is not null)
            {
                settings.Setup = setup;
            }
            await db.SaveChangesAsync();
            return Results.Ok(await SettingsViewAsync(db, settings));
        });
    }

    private static async Task<DojoSettingsView> SettingsViewAsync(NoxynDbContext db, DojoSettings settings)
    {
        var items = await db.DojoItems.AsNoTracking().ToListAsync();
        var setupIds = items.Where(i => i.Kind == "setup").Select(i => i.Id).ToHashSet();
        var checklist = items.SelectMany(i => i.Requires).Distinct()
            .Select(value => new DojoChecklistEntry(value, setupIds.Contains($"setup-{value}") ? $"setup-{value}" : null, value.StartsWith("account:", StringComparison.Ordinal) || value == "ssh"))
            .OrderBy(e => e.Manual).ThenBy(e => e.Value, StringComparer.Ordinal)
            .ToList();
        return new(settings.ChallengeCount, settings.WeekdayMap, settings.Setup, checklist);
    }

    private static async Task<Validator> ValidateItemAsync(NoxynDbContext db, DojoItemInput input, string? selfId)
    {
        var v = new Validator();
        v.Title(input.Title);
        if (input.Kind is null || !DojoVocab.Kinds.Contains(input.Kind))
        {
            v.Add("kind", $"Kind must be one of: {string.Join(", ", DojoVocab.Kinds)}.");
        }

        if (input.Category is null || !DojoVocab.Categories.Contains(input.Category))
        {
            v.Add("category", $"Category must be one of: {string.Join(", ", DojoVocab.Categories)}.");
        }

        if (string.IsNullOrWhiteSpace(input.Platform) || input.Platform.Trim().Length > 40)
        {
            v.Add("platform", "Platform is required, 40 characters or fewer.");
        }

        HttpUrl(v, "url", input.Url, required: true);
        HttpUrl(v, "writeupUrl", input.WriteupUrl, required: false);
        if (string.IsNullOrWhiteSpace(input.Learn) || input.Learn.Trim().Length > LearnedMax)
        {
            v.Add("learn", $"Write the technique it teaches, {LearnedMax} characters or fewer.");
        }

        if (input.Rung is < 0 or > 999)
        {
            v.Add("rung", "Rung must be between 0 and 999.");
        }

        if (input.Difficulty is null or < 1 or > 5)
        {
            v.Add("difficulty", "Difficulty must be between 1 and 5.");
        }

        if (input.EstMinutes is null or < 1 or > 600)
        {
            v.Add("estMinutes", "Estimated minutes must be between 1 and 600.");
        }

        var requires = CleanList(input.Requires);
        if (requires.Count > 20 || requires.Any(r => r.Length > 40))
        {
            v.Add("requires", "At most 20 requirements, each 40 characters or fewer.");
        }

        if (CleanList(input.Warnings).Any(w => !DojoVocab.Warnings.Contains(w)))
        {
            v.Add("warnings", $"Warnings must be among: {string.Join(", ", DojoVocab.Warnings)}.");
        }

        var pairs = CleanList(input.Pairs);
        if (pairs.Count > 0)
        {
            var known = await db.DojoItems.Where(i => pairs.Contains(i.Id) && i.Kind == "challenge" && i.Id != selfId).Select(i => i.Id).ToListAsync();
            if (known.Count != pairs.Count)
            {
                v.Add("pairs", "Every pair must be the id of a challenge.");
            }
        }

        return v;
    }

    /// <summary>Copies the editable fields. Live malware always requires the analysis VM, as in the catalog.</summary>
    private static void ApplyItem(DojoItem item, DojoItemInput input)
    {
        item.Platform = input.Platform!.Trim();
        item.Title = input.Title!.Trim();
        item.Url = input.Url!.Trim();
        item.Difficulty = input.Difficulty!.Value;
        item.EstMinutes = input.EstMinutes!.Value;
        item.Learn = input.Learn!.Trim();
        item.Warnings = CleanList(input.Warnings);
        item.Requires = CleanList(input.Requires);
        if (item.Warnings.Contains("live-malware") && !item.Requires.Contains("vm"))
        {
            item.Requires = [.. item.Requires, "vm"];
        }

        item.WriteupUrl = Clean(input.WriteupUrl);
        item.Pairs = CleanList(input.Pairs);
    }

    private static void HttpUrl(Validator v, string field, string? url, bool required)
    {
        if (string.IsNullOrWhiteSpace(url))
        {
            if (required)
            {
                v.Add(field, "A link is required.");
            }

            return;
        }

        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) || uri.Scheme is not ("http" or "https") || url.Length > 2000)
        {
            v.Add(field, "Must be an http or https link.");
        }
    }

    private static List<string> CleanList(List<string>? values)
        => [.. (values ?? []).Where(s => !string.IsNullOrWhiteSpace(s)).Select(s => s.Trim()).Distinct()];
}
