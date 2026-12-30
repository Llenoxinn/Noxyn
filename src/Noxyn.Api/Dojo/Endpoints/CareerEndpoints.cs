using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Endpoints;

namespace Noxyn.Api.Dojo.Endpoints;

public record CareerItemInput(string? Kind, string? Track, string? Provider, string? Title, string? Url, string? Level, string? Cost, string? CostNote,
    string? Credential, string? Why, List<string>? Dojo);

public record CareerProgressInput(string? Status, string? EarnedOn, string? CredentialUrl);

public record CareerItemView(CareerItem Item, CareerProgress? Progress, int PrepCount);

public record CareerResume(string Text);

public static partial class DojoEndpoints
{
    private static void MapCareer(RouteGroupBuilder dojo)
    {
        var group = dojo.MapGroup("/career");

        group.MapGet("/items", async (NoxynDbContext db, TimeProvider clock, string? track, string? cost, string? level) =>
        {
            var query = db.CareerItems.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(track))
            {
                query = query.Where(i => i.Track == track);
            }

            if (!string.IsNullOrEmpty(cost))
            {
                query = query.Where(i => i.Cost == cost);
            }

            if (!string.IsNullOrEmpty(level))
            {
                query = query.Where(i => i.Level == level);
            }

            var items = await query.ToListAsync();
            var progress = await db.CareerProgress.AsNoTracking().ToDictionaryAsync(p => p.ItemId);
            var dojoItems = await db.DojoItems.AsNoTracking().ToListAsync();
            var checkIns = await db.DojoCheckIns.AsNoTracking().ToListAsync();
            var today = DojoClock.ManilaDate(clock.GetUtcNow());
            return items
                .OrderBy(i => Array.IndexOf(DojoVocab.Tracks, i.Track)).ThenBy(i => Array.IndexOf(DojoVocab.Costs, i.Cost)).ThenBy(i => Array.IndexOf(DojoVocab.Levels, i.Level)).ThenBy(i => i.Title, StringComparer.OrdinalIgnoreCase)
                .Select(i => new CareerItemView(i, progress.GetValueOrDefault(i.Id), CareerRules.PrepCount(i, progress.GetValueOrDefault(i.Id), dojoItems, checkIns, today)));
        });

        group.MapPost("/items", async (CareerItemInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = ValidateCareer(input);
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
            for (var n = 2; await db.CareerItems.AnyAsync(i => i.Id == id); n++)
            {
                id = $"{baseId}-{n}";
            }

            var item = new CareerItem
            {
                Id = id,
                Kind = "",
                Track = "",
                Provider = "",
                Title = "",
                Url = "",
                Level = "",
                Cost = "",
                Credential = "",
                Why = "",
                Verified = "manual",
                CheckedAt = DojoClock.Key(DojoClock.ManilaDate(clock.GetUtcNow())),
                Source = "user",
            };
            ApplyCareer(item, input);
            db.CareerItems.Add(item);
            await db.SaveChangesAsync();
            return Results.Created($"/api/dojo/career/items/{item.Id}", item);
        });

        group.MapPut("/items/{id}", async (string id, CareerItemInput input, NoxynDbContext db) =>
        {
            var item = await db.CareerItems.FindAsync(id);
            if (item is null)
            {
                return Results.NotFound();
            }

            if (item.Source != "user")
            {
                return Conflict("Seed items are refreshed from career.json at startup. Add your own item instead.");
            }

            var v = ValidateCareer(input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            ApplyCareer(item, input);
            await db.SaveChangesAsync();
            return Results.Ok(item);
        });

        group.MapPut("/items/{id}/progress", async (string id, CareerProgressInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var item = await db.CareerItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == id);
            if (item is null)
            {
                return Results.NotFound();
            }

            var v = new Validator();
            if (input.Status != "open" && (input.Status is null || !DojoVocab.CareerStatuses.Contains(input.Status)))
            {
                v.Add("status", $"Status must be one of: {string.Join(", ", DojoVocab.CareerStatuses)}, open.");
            }

            var now = clock.GetUtcNow();
            var today = DojoClock.ManilaDate(now);
            var current = await db.CareerProgress.FindAsync(id);
            // The earned date only counts when earning; other statuses discard it, so it is not checked for them.
            if (input.Status == "earned" && !string.IsNullOrWhiteSpace(input.EarnedOn))
            {
                if (!DateOnly.TryParseExact(input.EarnedOn, "yyyy-MM-dd", out var earned))
                {
                    v.Add("earnedOn", "Earned date must be yyyy-MM-dd.");
                }
                else if (earned > today)
                {
                    v.Add("earnedOn", "Earned date cannot be in the future.");
                }
                else if (current?.StartedOn is { } started && earned < DojoClock.Parse(started))
                {
                    v.Add("earnedOn", $"Earned date cannot be before the start date ({started}).");
                }
            }

            HttpUrl(v, "credentialUrl", input.CredentialUrl, required: false);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            if (input.Status == "open")
            {
                if (current is not null)
                {
                    db.CareerProgress.Remove(current);
                    await db.SaveChangesAsync();
                }

                return Results.Ok(new CareerItemView(item, null, 0));
            }

            var progress = CareerRules.SetStatus(current, id, input.Status!, Clean(input.EarnedOn), input.CredentialUrl, today, now.UtcDateTime);
            if (current is null)
            {
                db.CareerProgress.Add(progress);
            }

            await db.SaveChangesAsync();
            var dojoItems = await db.DojoItems.AsNoTracking().ToListAsync();
            var checkIns = await db.DojoCheckIns.AsNoTracking().ToListAsync();
            return Results.Ok(new CareerItemView(item, progress, CareerRules.PrepCount(item, progress, dojoItems, checkIns, today)));
        });

        group.MapDelete("/items/{id}/progress", async (string id, NoxynDbContext db) =>
        {
            var item = await db.CareerItems.AsNoTracking().FirstOrDefaultAsync(i => i.Id == id);
            if (item is null)
            {
                return Results.NotFound();
            }

            var current = await db.CareerProgress.FindAsync(id);
            if (current is not null)
            {
                db.CareerProgress.Remove(current);
                await db.SaveChangesAsync();
            }

            return Results.Ok(new CareerItemView(item, null, 0));
        });

        group.MapGet("/resume", async (NoxynDbContext db) =>
            new CareerResume(CareerRules.Resume(await db.CareerItems.AsNoTracking().ToListAsync(), await db.CareerProgress.AsNoTracking().ToListAsync())));
    }

    private static Validator ValidateCareer(CareerItemInput input)
    {
        var v = new Validator();
        v.Title(input.Title);
        OneOf(v, "kind", input.Kind, DojoVocab.CareerKinds);
        OneOf(v, "track", input.Track, DojoVocab.Tracks);
        OneOf(v, "level", input.Level, DojoVocab.Levels);
        OneOf(v, "cost", input.Cost, DojoVocab.Costs);
        OneOf(v, "credential", input.Credential, DojoVocab.Credentials);
        if (string.IsNullOrWhiteSpace(input.Provider) || input.Provider.Trim().Length > 80)
        {
            v.Add("provider", "Provider is required, 80 characters or fewer.");
        }

        HttpUrl(v, "url", input.Url, required: true);
        if (string.IsNullOrWhiteSpace(input.Why) || input.Why.Trim().Length > LearnedMax)
        {
            v.Add("why", $"Say what it is worth, {LearnedMax} characters or fewer.");
        }

        v.MaxLength("costNote", "Cost note", Clean(input.CostNote), 200);
        if (CleanList(input.Dojo).Any(c => !DojoVocab.Categories.Contains(c)))
        {
            v.Add("dojo", $"Dojo categories must be among: {string.Join(", ", DojoVocab.Categories)}.");
        }

        return v;
    }

    private static void OneOf(Validator v, string field, string? value, string[] allowed)
    {
        if (value is null || !allowed.Contains(value))
        {
            v.Add(field, $"Must be one of: {string.Join(", ", allowed)}.");
        }
    }

    private static void ApplyCareer(CareerItem item, CareerItemInput input)
    {
        item.Kind = input.Kind!;
        item.Track = input.Track!;
        item.Provider = input.Provider!.Trim();
        item.Title = input.Title!.Trim();
        item.Url = input.Url!.Trim();
        item.Level = input.Level!;
        item.Cost = input.Cost!;
        item.CostNote = Clean(input.CostNote);
        item.Credential = input.Credential!;
        item.Why = input.Why!.Trim();
        item.Dojo = CleanList(input.Dojo);
    }
}
