using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;
using Noxyn.Api.Review;

namespace Noxyn.Api.Dojo.Endpoints;

public record DojoTodayInput(string? Mode, string? Category);

public record DojoRerollInput(string? ItemId);

public record DojoCheckInInput(string? ItemId, string? Status, string? Learned, string? Stuck, int? Minutes);

public record DojoDayItemView(string Slot, int Order, DojoItem Item, DojoCheckIn? CheckIn);

public record DojoDayView(string Date, string Mode, string Category, bool RerollUsed, List<DojoDayItemView> Items, List<string> BlockedBy);

public record DojoPending(bool Pending, string SuggestedCategory);

/// <summary>The Dojo API from m7-dojo.md. Noxyn only recommends and links out; nothing here contacts a platform.</summary>
public static partial class DojoEndpoints
{
    public const int LearnedMax = 280;

    public static void MapDojoEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/dojo");

        group.MapGet("/today", async (NoxynDbContext db, TimeProvider clock) =>
        {
            var today = DojoClock.ManilaDate(clock.GetUtcNow());
            var day = await LoadDay(db, today);
            if (day is null)
            {
                return Results.Ok(new DojoPending(true, DojoSelector.ResolveCategory(await InputAsync(db, today))));
            }

            return Results.Ok(await ViewAsync(db, day, today));
        });

        group.MapPost("/today", async (DojoTodayInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = new Validator();
            if (input.Mode is null || !DojoVocab.Modes.Contains(input.Mode))
            {
                v.Add("mode", $"Mode must be one of: {string.Join(", ", DojoVocab.Modes)}.");
            }

            if (input.Category is not null && input.Category != "review" && !DojoVocab.Categories.Contains(input.Category))
            {
                v.Add("category", $"Category must be review or one of: {string.Join(", ", DojoVocab.Categories)}.");
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow();
            var today = DojoClock.ManilaDate(now);
            if (await LoadDay(db, today) is not null)
            {
                return Conflict("Today's set already exists. It stays frozen until Manila midnight.");
            }

            var plan = DojoSelector.Plan(await InputAsync(db, today), input.Mode!, input.Category);
            var day = new DojoDay
            {
                Date = DojoClock.Key(today),
                Mode = plan.Mode,
                Category = plan.Category,
                CreatedAt = now.UtcDateTime,
                Items = [.. plan.Items.Select((p, i) => new DojoDayItem { ItemId = p.ItemId, Slot = p.Slot, Order = i })],
            };
            db.DojoDays.Add(day);
            try
            {
                await db.SaveChangesAsync();
            }
            catch (DbUpdateException)
            {
                // Two tabs confirmed at once: the unique date index keeps the first.
                return Conflict("Today's set already exists. It stays frozen until Manila midnight.");
            }

            return Results.Created("/api/dojo/today", await ViewAsync(db, day, today, plan.BlockedBy));
        });

        group.MapPost("/today/reroll", async (DojoRerollInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var today = DojoClock.ManilaDate(clock.GetUtcNow());
            var day = await db.DojoDays.Include(d => d.Items).FirstOrDefaultAsync(d => d.Date == DojoClock.Key(today));
            if (day is null)
            {
                return Results.NotFound();
            }

            if (day.RerollUsed)
            {
                return Conflict("Today's reroll is already used.");
            }

            var v = new Validator();
            var target = day.Items.FirstOrDefault(i => i.ItemId == input.ItemId);
            if (target is null)
            {
                v.Add("itemId", "That item is not in today's set.");
                return v.ToResult();
            }

            if (await db.DojoCheckIns.AnyAsync(c => c.ItemId == target.ItemId && c.Date == day.Date))
            {
                v.Add("itemId", "That item is already checked in today.");
                return v.ToResult();
            }

            var plan = new DojoPlan(day.Mode, day.Category, [.. day.Items.OrderBy(i => i.Order).Select(i => new DojoPlanItem(i.ItemId, i.Slot))], []);
            var next = DojoSelector.Reroll(await InputAsync(db, today), plan, target.ItemId);
            if (next is null)
            {
                v.Add("itemId", "Nothing else is eligible for this slot today.");
                return v.ToResult();
            }

            // Claim the reroll in one conditional update, so two tabs cannot both reroll. The claim and the swap share a
            // transaction: a refusal or failure after the claim rolls it back instead of burning the day's reroll.
            await using var tx = await db.Database.BeginTransactionAsync();
            var claimed = await db.DojoDays.Where(d => d.Id == day.Id && !d.RerollUsed).ExecuteUpdateAsync(u => u.SetProperty(d => d.RerollUsed, true));
            if (claimed == 0)
            {
                return Conflict("Today's reroll is already used.");
            }

            // A new lesson brings its own pair, so the old pair must not have been checked in either.
            var leaving = plan.Items.Select(i => i.ItemId).Except(next.Select(i => i.ItemId)).ToList();
            if (await db.DojoCheckIns.AnyAsync(c => leaving.Contains(c.ItemId) && c.Date == day.Date))
            {
                v.Add("itemId", "Its paired challenge is already checked in today.");
                return v.ToResult();
            }

            db.DojoDayItems.RemoveRange(day.Items);
            day.Items = [.. next.Select((p, i) => new DojoDayItem { ItemId = p.ItemId, Slot = p.Slot, Order = i })];
            day.RerollUsed = true;
            await db.SaveChangesAsync();
            await tx.CommitAsync();
            return Results.Ok(await ViewAsync(db, day, today));
        });

        group.MapPost("/checkins", async (DojoCheckInInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = new Validator();
            var item = input.ItemId is null ? null : await db.DojoItems.FindAsync(input.ItemId);
            if (item is null)
            {
                v.Add("itemId", $"Unknown item '{input.ItemId}'.");
            }

            ValidateCheckIn(v, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow();
            var checkIn = new DojoCheckIn
            {
                ItemId = item!.Id,
                Date = DojoClock.Key(DojoClock.ManilaDate(now)),
                Status = input.Status!,
                Learned = Clean(input.Learned),
                Stuck = Clean(input.Stuck),
                Minutes = input.Minutes,
                CreatedAt = now.UtcDateTime,
            };
            db.DojoCheckIns.Add(checkIn);

            // Solving setup-<value> ticks that value in "My setup".
            if (item.Kind == "setup" && checkIn.Status == "solved" && item.Id.StartsWith("setup-", StringComparison.Ordinal))
            {
                var settings = await SettingsAsync(db);
                var value = item.Id["setup-".Length..];
                if (!settings.Setup.Contains(value))
                {
                    settings.Setup = [.. settings.Setup, value];
                }
            }

            await db.SaveChangesAsync();
            return Results.Created($"/api/dojo/checkins/{checkIn.Id}", checkIn);
        });

        group.MapPost("/checkins/{id:int}/promote", async (int id, NoxynDbContext db, TimeProvider clock) =>
        {
            var checkIn = await db.DojoCheckIns.FindAsync(id);
            if (checkIn is null)
            {
                return Results.NotFound();
            }

            if (checkIn.NoteId is not null)
            {
                return Conflict("This check-in is already a note.");
            }

            var item = await db.DojoItems.FindAsync(checkIn.ItemId);
            var now = clock.GetUtcNow().UtcDateTime;
            var note = PromoteToNote(item!, checkIn, now);
            db.Notes.Add(note);
            await db.SaveChangesAsync();
            checkIn.NoteId = note.Id;
            await CardSync.SyncAsync(db, note, now);
            await db.SaveChangesAsync();
            return Results.Created($"/api/notes/{note.Id}", note);
        });

        MapBrowse(group);
        MapCareer(group);
    }

    /// <summary>Solved and attempted need what was learned (1-280) and minutes; attempted also needs where it got stuck.</summary>
    private static void ValidateCheckIn(Validator v, DojoCheckInInput input)
    {
        if (input.Status is null || !DojoVocab.Statuses.Contains(input.Status))
        {
            v.Add("status", $"Status must be one of: {string.Join(", ", DojoVocab.Statuses)}.");
            return;
        }

        if (input.Status == "skipped")
        {
            v.MaxLength("learned", "What I learned", Clean(input.Learned), LearnedMax);
            v.MaxLength("stuck", "Where I got stuck", Clean(input.Stuck), LearnedMax);
            return;
        }

        if (Clean(input.Learned) is null)
        {
            v.Add("learned", "Write what you learned.");
        }

        v.MaxLength("learned", "What I learned", Clean(input.Learned), LearnedMax);
        if (input.Minutes is null or < 1 or > 600)
        {
            v.Add("minutes", "Minutes must be between 1 and 600.");
        }

        if (input.Status == "attempted" && Clean(input.Stuck) is null)
        {
            v.Add("stuck", "Write where you got stuck.");
        }

        v.MaxLength("stuck", "Where I got stuck", Clean(input.Stuck), LearnedMax);
    }

    /// <summary>A note in course DOJO: "&lt;platform&gt;: &lt;title&gt;", tagged dojo/&lt;category&gt; and platform/&lt;platform&gt;, body from the template.</summary>
    public static Note PromoteToNote(DojoItem item, DojoCheckIn checkIn, DateTime now)
    {
        var title = $"{item.Platform}: {item.Title}";
        if (title.Length > 200)
        {
            title = title[..200].TrimEnd();
        }

        var technique = item.Kind == "writeup" ? "Technique I'm stealing" : "Technique learned";
        var minutes = checkIn.Minutes is { } m ? $", {m} min" : "";
        var body = $"""
            - **Link:** {item.Url}
            - **Category:** {item.Category}
            - **Status:** {checkIn.Status}{minutes}, {checkIn.Date}

            ## What I tried

            {checkIn.Stuck ?? ""}

            ## The solve



            ## {technique}

            {checkIn.Learned ?? ""}

            """;
        return new Note
        {
            CourseCode = "DOJO",
            Title = title,
            Body = body,
            Tags = [$"dojo/{item.Category}", $"platform/{item.Platform}"],
            CreatedAt = now,
            UpdatedAt = now,
        };
    }

    private static string? Clean(string? text) => string.IsNullOrWhiteSpace(text) ? null : text.Trim();

    private static IResult Conflict(string title) => Results.Problem(title: title, statusCode: StatusCodes.Status409Conflict);

    private static Task<DojoDay?> LoadDay(NoxynDbContext db, DateOnly today)
        => db.DojoDays.AsNoTracking().Include(d => d.Items).FirstOrDefaultAsync(d => d.Date == DojoClock.Key(today));

    private static async Task<DojoSettings> SettingsAsync(NoxynDbContext db)
    {
        var settings = await db.DojoSettings.FirstOrDefaultAsync();
        if (settings is null)
        {
            settings = new DojoSettings();
            db.DojoSettings.Add(settings);
        }

        return settings;
    }

    /// <summary>Everything the selector reads, with items in catalog order (seed files first, then user items by id).</summary>
    private static async Task<DojoInput> InputAsync(NoxynDbContext db, DateOnly today)
    {
        var items = await db.DojoItems.AsNoTracking().ToListAsync();
        var order = CatalogOrder.Value;
        items = [.. items.OrderBy(i => order.GetValueOrDefault(i.Id, int.MaxValue)).ThenBy(i => i.Id, StringComparer.Ordinal)];
        var checkIns = await db.DojoCheckIns.AsNoTracking().ToListAsync();
        var dead = (await db.DojoDeadLinks.AsNoTracking().Select(d => d.ItemId).ToListAsync()).ToHashSet();
        var settings = await db.DojoSettings.AsNoTracking().FirstOrDefaultAsync() ?? new DojoSettings();
        var key = DojoClock.Key(today);
        var shown = await db.DojoDayItems.AsNoTracking()
            .Join(db.DojoDays.AsNoTracking(), i => i.DayId, d => d.Id, (i, d) => new { d.Date, i.ItemId, i.Slot })
            .Where(x => x.Date != key)
            .ToListAsync();
        return new(items, checkIns, dead, settings, [.. shown.Select(x => new DojoShown(x.Date, x.ItemId, x.Slot))], today);
    }

    private static readonly Lazy<Dictionary<string, int>> CatalogOrder = new(() =>
        DojoCatalog.LoadItems().Select((item, i) => (item.Id, i)).ToDictionary(x => x.Id, x => x.i));

    /// <summary>The frozen day with each item and today's latest check-in. BlockedBy is worked out live, so ticking an account clears it.</summary>
    private static async Task<DojoDayView> ViewAsync(NoxynDbContext db, DojoDay day, DateOnly today, List<string>? blockedBy = null)
    {
        var ids = day.Items.Select(i => i.ItemId).ToList();
        var items = await db.DojoItems.AsNoTracking().Where(i => ids.Contains(i.Id)).ToDictionaryAsync(i => i.Id);
        var checkIns = (await db.DojoCheckIns.AsNoTracking().Where(c => ids.Contains(c.ItemId) && c.Date == day.Date).ToListAsync())
            .GroupBy(c => c.ItemId)
            .ToDictionary(g => g.Key, g => g.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id).Last());
        if (blockedBy is null)
        {
            blockedBy = day.Items.Any(i => i.Slot is "challenge" or "lesson" or "setup") || day.Category == "review" || day.Mode == "light"
                ? []
                : DojoSelector.Plan(await InputAsync(db, today), day.Mode, day.Category).BlockedBy;
        }

        return new(day.Date, day.Mode, day.Category, day.RerollUsed,
            [.. day.Items.OrderBy(i => i.Order).Select(i => new DojoDayItemView(i.Slot, i.Order, items[i.ItemId], checkIns.GetValueOrDefault(i.ItemId)))],
            blockedBy);
    }
}
