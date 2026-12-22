using System.Globalization;

namespace Noxyn.Api.Dojo;

/// <summary>What the selector needs. Items must be in catalog order (ties break on it). Dates are Manila dates.</summary>
public record DojoInput(IReadOnlyList<DojoItem> Items, IReadOnlyList<DojoCheckIn> CheckIns, IReadOnlySet<string> Dead, DojoSettings Settings, IReadOnlyList<DojoShown> Shown, DateOnly Today);

/// <summary>An item already placed on a past day, used to show a strike-2 writeup only once.</summary>
public record DojoShown(string Date, string ItemId, string Slot);

public record DojoPlanItem(string ItemId, string Slot);

public record DojoPlan(string Mode, string Category, List<DojoPlanItem> Items, List<string> BlockedBy);

public static class DojoClock
{
    /// <summary>Asia/Manila is UTC+8 all year (no DST).</summary>
    public static DateOnly ManilaDate(DateTimeOffset now) => DateOnly.FromDateTime(now.UtcDateTime.AddHours(8));

    public static string Key(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static DateOnly Parse(string key) => DateOnly.ParseExact(key, "yyyy-MM-dd", CultureInfo.InvariantCulture);
}

/// <summary>The daily flow from m7-dojo.md as pure functions: no database, no clock.</summary>
public static class DojoSelector
{
    public const int ResurfaceDays = 3;

    public static string CategoryFor(DojoInput input) => CategoryFor(input, new State(input));

    /// <summary>The category a plan will actually use: the weekday's (or the override), or the fallback when it has nothing open.</summary>
    public static string ResolveCategory(DojoInput input, string? categoryOverride = null) => Resolve(input, new State(input), categoryOverride);

    private static string Resolve(DojoInput input, State s, string? categoryOverride)
    {
        var category = categoryOverride ?? CategoryFor(input, s);
        return category != "review" && !s.HasOpenChallenge(category)
            ? Weakest(s, requireOpen: true) ?? DojoVocab.Categories.FirstOrDefault(s.HasOpenChallenge) ?? category
            : category;
    }

    public static DojoPlan Plan(DojoInput input, string mode, string? categoryOverride)
    {
        var s = new State(input);
        var category = Resolve(input, s, categoryOverride);

        var items = new List<DojoPlanItem>();
        var blocked = new List<string>();
        var taken = new HashSet<string>();
        void Add(string id, string slot)
        {
            items.Add(new(id, slot));
            taken.Add(id);
        }

        if (category == "review")
        {
            var due = s.Due(taken).Take(input.Settings.ChallengeCount).ToList();
            due.ForEach(i => Add(i.Id, "challenge"));
            if (due.Count == 0)
            {
                mode = "light";
            }
        }
        else if (mode is "solve" or "learn")
        {
            var lesson = mode == "learn" ? s.Lesson(category, taken) : null;
            if (lesson is not null)
            {
                Add(lesson.Id, "lesson");
                var pair = s.Pair(lesson, taken);
                if (pair is not null)
                {
                    Add(pair.Id, "challenge");
                }
            }
            else
            {
                var want = mode == "learn" ? 1 : input.Settings.ChallengeCount;
                foreach (var item in s.Due(taken).Concat(s.Ladder(category, taken)).DistinctBy(i => i.Id).Take(want).ToList())
                {
                    Add(item.Id, "challenge");
                }
                if (!items.Any(i => i.Slot == "challenge") && s.HasOpenChallenge(category))
                {
                    var (setup, missing) = s.SetupFallback(category);
                    if (setup is not null)
                    {
                        Add(setup.Id, "setup");
                    }
                    blocked.AddRange(missing);
                }
            }
        }

        var writeup = s.Writeup(category, taken);
        if (writeup is not null)
        {
            Add(writeup.Id, "writeup");
        }

        return new(mode, category, items, blocked);
    }

    /// <summary>
    /// The plan's items after swapping one item for the next eligible item for the same slot, excluding everything already
    /// in the plan; null if nothing fits. In Learn mode the challenge is the lesson's next pair, and a new lesson brings its own pair.
    /// </summary>
    public static List<DojoPlanItem>? Reroll(DojoInput input, DojoPlan plan, string itemId)
    {
        var s = new State(input);
        var taken = plan.Items.Select(i => i.ItemId).ToHashSet();
        var items = plan.Items.ToList();
        var target = items.First(i => i.ItemId == itemId);
        var lesson = items.FirstOrDefault(i => i.Slot == "lesson");
        var pairSlot = items.FirstOrDefault(i => i.Slot == "challenge");

        if (target.Slot == "lesson")
        {
            var nextLesson = s.Lesson(plan.Category, taken);
            if (nextLesson is null)
            {
                return null;
            }

            items[items.IndexOf(target)] = target with { ItemId = nextLesson.Id };
            taken.Add(nextLesson.Id);
            var pair = s.Pair(nextLesson, taken);
            if (pairSlot is not null)
            {
                if (pair is null)
                {
                    items.Remove(pairSlot);
                }
                else
                {
                    items[items.IndexOf(pairSlot)] = pairSlot with { ItemId = pair.Id };
                }
            }
            else if (pair is not null)
            {
                items.Insert(items.FindIndex(i => i.Slot == "lesson") + 1, new(pair.Id, "challenge"));
            }

            return items;
        }

        var next = target.Slot switch
        {
            "challenge" when lesson is not null => s.Pair(s.Item(lesson.ItemId), taken),
            "challenge" => s.Due(taken).Concat(plan.Category == "review" ? [] : s.Ladder(plan.Category, taken)).FirstOrDefault(),
            "writeup" => s.Writeup(plan.Category, taken),
            _ => null,
        };
        if (next is null)
        {
            return null;
        }

        items[items.IndexOf(target)] = target with { ItemId = next.Id };
        return items;
    }

    private static string CategoryFor(DojoInput input, State s)
    {
        var map = input.Settings.WeekdayMap.Count == 7 ? input.Settings.WeekdayMap : [.. DojoSettings.DefaultWeekdayMap];
        var entry = map[((int)input.Today.DayOfWeek + 6) % 7];
        return entry switch
        {
            "stego-osint" => StegoWeek(input.Today) ? "stego" : "osint",
            "weakest" => Weakest(s, requireOpen: false) ?? "web",
            _ => entry,
        };
    }

    /// <summary>Monday of ISO week 1 of 2026, the anchor for the Friday alternation.</summary>
    private static readonly DateOnly AlternationStart = new(2025, 12, 29);

    /// <summary>
    /// Stego on even ISO weeks of 2026 and OSINT on odd ones, then continuing week by week, so a 53-week year
    /// (like 2026) never gives two OSINT Fridays in a row.
    /// </summary>
    private static bool StegoWeek(DateOnly day)
    {
        var weeks = (int)Math.Floor((day.DayNumber - AlternationStart.DayNumber) / 7.0);
        return Math.Abs(weeks % 2) == 1;
    }

    /// <summary>The focus category with the lowest share of solved challenges; ties in Mon-Thu order.</summary>
    private static string? Weakest(State s, bool requireOpen) => DojoVocab.FocusCategories
        .Where(c => s.ChallengeCount(c) > 0 && (!requireOpen || s.HasOpenChallenge(c)))
        .OrderBy(c => (double)s.SolvedCount(c) / s.ChallengeCount(c))
        .ThenBy(c => Array.IndexOf(DojoVocab.FocusCategories, c))
        .Cast<string?>()
        .FirstOrDefault();

    private sealed class State
    {
        private readonly DojoInput _in;
        private readonly Dictionary<string, int> _order;
        private readonly Dictionary<string, DojoItem> _byId;
        private readonly Dictionary<string, DojoCheckIn> _latest;
        private readonly Dictionary<string, List<DateOnly>> _attempts;
        private readonly HashSet<string> _ticked;

        public State(DojoInput input)
        {
            _in = input;
            _order = input.Items.Select((item, i) => (item.Id, i)).ToDictionary(x => x.Id, x => x.i);
            _byId = input.Items.ToDictionary(i => i.Id);
            _latest = input.CheckIns.GroupBy(c => c.ItemId)
                .ToDictionary(g => g.Key, g => g.OrderBy(c => c.CreatedAt).ThenBy(c => c.Id).Last());
            _attempts = input.CheckIns.Where(c => c.Status == "attempted").GroupBy(c => c.ItemId)
                .ToDictionary(g => g.Key, g => g.Select(c => DojoClock.Parse(c.Date)).Order().ToList());
            _ticked = [.. input.Settings.Setup];
            foreach (var item in input.Items.Where(i => i.Kind == "setup" && IsSolved(i.Id) && i.Id.StartsWith("setup-")))
            {
                _ticked.Add(item.Id["setup-".Length..]);
            }
        }

        private string TodayKey => DojoClock.Key(_in.Today);

        public DojoItem Item(string id) => _byId[id];

        private bool IsSolved(string id) => _latest.TryGetValue(id, out var c) && c.Status == "solved";

        private bool SkippedToday(string id) => _latest.TryGetValue(id, out var c) && c.Status == "skipped" && c.Date == TodayKey;

        private DateOnly? DueOn(string id) => _latest.TryGetValue(id, out var c) && c.Status == "attempted"
            ? _attempts[id][^1].AddDays(ResurfaceDays)
            : null;

        private bool Ready(DojoItem item) => item.Requires.All(_ticked.Contains);

        /// <summary>Could be picked today: not solved, not flagged dead, not skipped today, and not waiting to resurface.</summary>
        private bool Open(DojoItem item) => !_in.Dead.Contains(item.Id) && !IsSolved(item.Id) && !SkippedToday(item.Id)
            && !(DueOn(item.Id) is { } due && _in.Today < due);

        private IEnumerable<DojoItem> Of(string category, string kind) => _in.Items.Where(i => i.Category == category && i.Kind == kind);

        public int ChallengeCount(string category) => Of(category, "challenge").Count();

        public int SolvedCount(string category) => Of(category, "challenge").Count(i => IsSolved(i.Id));

        public bool HasOpenChallenge(string category) => Of(category, "challenge").Any(Open);

        /// <summary>Attempted items whose 3 days are up, any category, oldest attempt first.</summary>
        public IEnumerable<DojoItem> Due(HashSet<string> taken) => _in.Items
            .Where(i => i.Kind == "challenge" && !taken.Contains(i.Id) && DueOn(i.Id) is { } due && _in.Today >= due && Open(i) && Ready(i))
            .OrderBy(i => DueOn(i.Id)).ThenBy(i => _order[i.Id]);

        public IEnumerable<DojoItem> Ladder(string category, HashSet<string> taken) => Of(category, "challenge")
            .Where(i => !taken.Contains(i.Id) && Open(i) && Ready(i))
            .OrderBy(i => i.Rung).ThenBy(i => _order[i.Id]);

        public DojoItem? Lesson(string category, HashSet<string> taken) => Of(category, "lesson")
            .Where(i => !taken.Contains(i.Id) && Open(i) && Ready(i))
            .OrderBy(i => i.Rung).ThenBy(i => _order[i.Id])
            .FirstOrDefault();

        public DojoItem? Pair(DojoItem lesson, HashSet<string> taken) => lesson.Pairs
            .Select(id => _byId.GetValueOrDefault(id))
            .OfType<DojoItem>()
            .Where(i => !taken.Contains(i.Id) && Open(i) && Ready(i))
            .OrderBy(i => i.Difficulty).ThenBy(i => i.Rung).ThenBy(i => _order[i.Id])
            .FirstOrDefault();

        /// <summary>A strike-2 unlock first (shown once), then the next unread standalone writeup in the category, then in any category.</summary>
        public DojoItem? Writeup(string category, HashSet<string> taken)
        {
            var unlocked = _in.Items
                .Where(i => i.Kind == "challenge" && !taken.Contains(i.Id) && !_in.Dead.Contains(i.Id)
                    && _latest.TryGetValue(i.Id, out var c) && c.Status == "attempted" && _attempts[i.Id].Count >= 2
                    && !_in.Shown.Any(sh => sh.ItemId == i.Id && sh.Slot == "writeup" && DojoClock.Parse(sh.Date) >= _attempts[i.Id][^1]))
                .OrderBy(i => _attempts[i.Id][^1]).ThenBy(i => _order[i.Id])
                .FirstOrDefault();
            if (unlocked is not null)
            {
                return unlocked;
            }

            var unread = _in.Items.Where(i => i.Kind == "writeup" && !taken.Contains(i.Id) && Open(i) && Ready(i)).ToList();
            return unread.Where(i => i.Category == category).OrderBy(i => i.Rung).ThenBy(i => _order[i.Id]).FirstOrDefault()
                ?? unread.OrderBy(i => Array.IndexOf(DojoVocab.Categories, i.Category)).ThenBy(i => i.Rung).ThenBy(i => _order[i.Id]).FirstOrDefault();
        }

        /// <summary>Every open challenge is blocked by setup: offer the setup item that unblocks the most, or list the values with no setup item.</summary>
        public (DojoItem? Setup, List<string> Missing) SetupFallback(string category)
        {
            var missing = Of(category, "challenge").Where(Open)
                .SelectMany(i => i.Requires.Where(r => !_ticked.Contains(r)))
                .ToList();
            var best = missing.Where(v => SetupItem(v) is not null)
                .GroupBy(v => v)
                .OrderByDescending(g => g.Count()).ThenBy(g => _order[SetupItem(g.Key)!.Id])
                .Select(g => SetupItem(g.Key))
                .FirstOrDefault();
            if (best is null)
            {
                return (null, [.. missing.Distinct().Order()]);
            }

            // Walk down to a setup item whose own prerequisites are met.
            for (var guard = 0; guard < 20; guard++)
            {
                var prerequisite = best.Requires.Where(r => !_ticked.Contains(r)).Select(SetupItem).OfType<DojoItem>().FirstOrDefault();
                if (prerequisite is null)
                {
                    break;
                }
                best = prerequisite;
            }
            return (best, []);
        }

        private DojoItem? SetupItem(string value)
            => _byId.TryGetValue($"setup-{value}", out var item) && !_in.Dead.Contains(item.Id) && !IsSolved(item.Id) ? item : null;
    }
}
