using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Dojo;
using Noxyn.Api.Dojo.Endpoints;
using Noxyn.Api.Domain;
using Noxyn.Api.Files;
using Noxyn.Api.Review;

namespace Noxyn.Api.Endpoints;

/// <summary>
/// The JSON that GET /api/export writes. Courses are fixed data (P8), so a restore takes only their mark and colour from the file.
/// The Dojo and Career lists come all together or not at all: an export from before Dojo has none of them.
/// </summary>
public sealed record ExportFile(
    List<RestoreCourse>? Courses,
    List<TaskItem>? Tasks,
    List<ScheduleSlot>? Schedule,
    List<Note>? Notes,
    List<ReviewCard>? ReviewCards,
    List<FocusSession>? Focus,
    RestoreSemester? Semester = null,
    List<DojoItem>? DojoItems = null,
    List<DojoDay>? DojoDays = null,
    List<DojoDayItem>? DojoDayItems = null,
    List<DojoCheckIn>? DojoCheckIns = null,
    List<DojoSettings>? DojoSettings = null,
    List<DojoDeadLink>? DojoDeadLinks = null,
    List<CareerItem>? CareerItems = null,
    List<CareerProgress>? CareerProgress = null,
    List<StoredFile>? Files = null,
    List<FileHighlight>? Highlights = null,
    List<TaskImport>? TaskImports = null,
    List<Absence>? Absences = null,
    List<AbsenceLimit>? AbsenceLimits = null,
    List<CourseLink>? CourseLinks = null,
    List<ExamNote>? ExamNotes = null);

// System.Text.Json calls a setter only when the key is in the file, so these two shapes can tell "absent" (a file from
// before the field: keep the current value) from null (back to the default).

/// <summary>What a restore reads from a course: the code, and the mark and colour if the file has them.</summary>
public sealed class RestoreCourse
{
    private readonly string? _mark;
    private readonly string? _color;

    public string? Code { get; init; }

    public string? Mark
    {
        get => _mark;
        init => (_mark, HasMark) = (value, true);
    }

    public string? Color
    {
        get => _color;
        init => (_color, HasColor) = (value, true);
    }

    [JsonIgnore]
    public bool HasMark { get; private init; }

    [JsonIgnore]
    public bool HasColor { get; private init; }
}

/// <summary>The semester in a file: the dates, and the name if the file has one.</summary>
public sealed class RestoreSemester
{
    private readonly string? _name;

    public DateOnly? StartDate { get; init; }
    public DateOnly? EndDate { get; init; }

    public string? Name
    {
        get => _name;
        init => (_name, HasName) = (value, true);
    }

    [JsonIgnore]
    public bool HasName { get; private init; }
}

/// <summary>
/// A null count means the file, being older, has no such part, and that part stays as it is. A backup holds the list
/// of files, not the files: FilesWithoutCopy counts the listed ones whose copy is not on this computer.
/// </summary>
public sealed record RestoreCounts(int Tasks, int Schedule, int Notes, int ReviewCards, int Focus, int? DojoCheckIns, int? CareerProgress, int? Files, int? Highlights, int? FilesWithoutCopy, int? Absences, int? CourseLinks);

/// <summary>The Dojo and Career rows a restore writes back.</summary>
internal sealed record DojoPart(
    List<DojoItem> Items,
    List<DojoDay> Days,
    List<DojoDayItem> DayItems,
    List<DojoCheckIn> CheckIns,
    List<DojoSettings> Settings,
    List<DojoDeadLink> DeadLinks,
    List<CareerItem> CareerItems,
    List<CareerProgress> Progress)
{
    public static bool In(ExportFile f) =>
        f.DojoItems is not null || f.DojoDays is not null || f.DojoDayItems is not null || f.DojoCheckIns is not null
        || f.DojoSettings is not null || f.DojoDeadLinks is not null || f.CareerItems is not null || f.CareerProgress is not null;

    public static DojoPart From(ExportFile f) =>
        new(f.DojoItems!, f.DojoDays!, f.DojoDayItems!, f.DojoCheckIns!, f.DojoSettings!, f.DojoDeadLinks!, f.CareerItems!, f.CareerProgress!);

    /// <summary>What is in the database now, for a file that has no Dojo part: Dojo is written back unchanged.</summary>
    public static async Task<DojoPart> LoadAsync(NoxynDbContext db) => new(
        await db.DojoItems.AsNoTracking().ToListAsync(),
        await db.DojoDays.AsNoTracking().ToListAsync(),
        await db.DojoDayItems.AsNoTracking().ToListAsync(),
        await db.DojoCheckIns.AsNoTracking().ToListAsync(),
        await db.DojoSettings.AsNoTracking().ToListAsync(),
        await db.DojoDeadLinks.AsNoTracking().ToListAsync(),
        await db.CareerItems.AsNoTracking().ToListAsync(),
        await db.CareerProgress.AsNoTracking().ToListAsync());
}

public static class RestoreEndpoints
{
    public static void MapRestoreEndpoints(this IEndpointRouteBuilder app)
    {
        // Checks the file and counts what it holds. Changes nothing.
        app.MapPost("/api/restore/preview", async (ExportFile file, NoxynDbContext db, FileStore store) =>
        {
            var v = await ValidateAsync(file, db);
            return v.IsValid ? Results.Ok(Count(file, store)) : v.ToResult();
        });

        // Backs up the database, then replaces tasks, schedule, notes, review cards, focus sessions, the semester, Dojo and Career in one transaction.
        app.MapPost("/api/restore", async (ExportFile file, NoxynDbContext db, DatabaseBackup backup, TimeProvider clock, FileStore store) =>
        {
            var v = await ValidateAsync(file, db);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var backupFile = backup.RunBeforeRestore((SqliteConnection)db.Database.GetDbConnection());

            await using var tx = await db.Database.BeginTransactionAsync();
            var dojo = DojoPart.In(file) ? DojoPart.From(file) : await DojoPart.LoadAsync(db);
            await db.DojoCheckIns.ExecuteDeleteAsync();
            await db.DojoDeadLinks.ExecuteDeleteAsync();
            await db.DojoDayItems.ExecuteDeleteAsync();
            await db.DojoDays.ExecuteDeleteAsync();
            await db.DojoSettings.ExecuteDeleteAsync();
            await db.CareerProgress.ExecuteDeleteAsync();
            await db.TaskImports.ExecuteDeleteAsync();
            await db.ExamNotes.ExecuteDeleteAsync();
            await db.ReviewCards.ExecuteDeleteAsync();
            await db.FocusSessions.ExecuteDeleteAsync();
            await db.Notes.ExecuteDeleteAsync();
            await db.Tasks.IgnoreQueryFilters().ExecuteDeleteAsync();
            await db.ScheduleSlots.ExecuteDeleteAsync();

            // The export leaves out deleted tasks, so a focus session can point at one. Keep the session, drop the link.
            var taskIds = file.Tasks!.Select(t => t.Id).ToHashSet();
            foreach (var s in file.Focus!.Where(s => s.TaskId is { } id && !taskIds.Contains(id)))
            {
                s.TaskId = null;
            }

            // Imports point at tasks by id, so an export from before them clears them instead of leaving links to the wrong tasks.
            foreach (var i in (file.TaskImports ?? []).Where(i => i.TaskId is { } id && !taskIds.Contains(id)))
            {
                i.TaskId = null;
            }

            // An export from before Files has no list, so the current one stays. Copies on disk are never removed here.
            if (file.Files is not null)
            {
                await db.Highlights.ExecuteDeleteAsync();
                await db.Files.ExecuteDeleteAsync();
                db.Files.AddRange(file.Files);
                db.Highlights.AddRange(file.Highlights!);
            }

            var courses = await db.Courses.Where(c => c.Type != CourseType.Practice).ToDictionaryAsync(c => c.Code);
            foreach (var c in file.Courses!)
            {
                if (c.Code is { } code && courses.TryGetValue(code, out var course))
                {
                    CourseEndpoints.Apply(course, c.HasMark ? c.Mark : course.Mark, c.HasColor ? c.Color : course.Color);
                }
            }

            db.Tasks.AddRange(file.Tasks!);
            db.TaskImports.AddRange(file.TaskImports ?? []);
            db.ScheduleSlots.AddRange(file.Schedule!);
            db.Notes.AddRange(file.Notes!);
            db.ReviewCards.AddRange(file.ReviewCards!);
            db.FocusSessions.AddRange(file.Focus!);
            db.ExamNotes.AddRange(file.ExamNotes ?? []);
            if (file.Absences is { } absences)
            {
                await db.Absences.ExecuteDeleteAsync();
                db.Absences.AddRange(absences);
            }

            if (file.AbsenceLimits is { } limits)
            {
                await db.AbsenceLimits.ExecuteDeleteAsync();
                db.AbsenceLimits.AddRange(limits);
            }

            if (file.CourseLinks is { } links)
            {
                await db.CourseLinks.ExecuteDeleteAsync();
                db.CourseLinks.AddRange(links);
            }
            // A file from before semesters has none: the current one stays.
            if (file.Semester is { } semester)
            {
                var name = semester.HasName ? semester.Name : (await SemesterEndpoints.GetAsync(db)).Name;
                await SemesterEndpoints.SaveAsync(db, new SemesterDates(semester.StartDate, semester.EndDate, name));
            }

            await RestoreDojoAsync(db, dojo, file.Notes!.Select(n => n.Id).ToHashSet());
            await db.SaveChangesAsync();

            // Cards in the file keep their progress; this only fills in cards for notes whose Q:/A: pairs have none.
            await CardSync.SyncAllAsync(db, clock.GetUtcNow().UtcDateTime);
            await tx.CommitAsync();

            return Results.Ok(new { restored = Count(file, store), backup = Path.GetFileName(backupFile) });
        });
    }

    private static RestoreCounts Count(ExportFile f, FileStore store)
        => new(f.Tasks!.Count, f.Schedule!.Count, f.Notes!.Count, f.ReviewCards!.Count, f.Focus!.Count, f.DojoCheckIns?.Count, f.CareerProgress?.Count,
            f.Files?.Count, f.Highlights?.Count, f.Files?.Count(x => !store.Exists(x)), f.Absences?.Count, f.CourseLinks?.Count);

    /// <summary>
    /// Both lists or neither. A stored name has to be one the server makes, with the extension of its kind: it becomes
    /// a path that gets read, deleted and opened.
    /// </summary>
    private static void ValidateFiles(Validator v, ExportFile f, HashSet<string> codes)
    {
        if (f.Files is null && f.Highlights is null)
        {
            return;
        }

        if (f.Files is null || f.Highlights is null || f.Files.Contains(null!) || f.Highlights.Contains(null!))
        {
            v.Add("file", "The Files part is incomplete: it needs files and highlights, or neither.");
            return;
        }

        static bool Unique<T>(IEnumerable<T> values, int count) => values.Distinct().Count() == count;

        if (f.Files.Any(x => x.Id <= 0) || !Unique(f.Files.Select(x => x.Id), f.Files.Count) || !Unique(f.Files.Select(x => x.StoredName), f.Files.Count))
        {
            v.Add("file", "File ids and stored names must be filled in and unique.");
        }

        if (f.Highlights.Any(h => h.Id <= 0) || !Unique(f.Highlights.Select(h => h.Id), f.Highlights.Count))
        {
            v.Add("file", "Highlight ids must be positive and unique.");
        }

        foreach (var x in f.Files)
        {
            if (x.CourseCode is null || !codes.Contains(x.CourseCode))
            {
                v.Add("file", $"File {x.Id} has an unknown course code '{x.CourseCode}'.");
            }

            if (!FileStore.Kinds.Contains(x.Kind) || !FileStore.IsStoredName(x.StoredName, x.Kind))
            {
                v.Add("file", $"File {x.Id} does not name a copy Noxyn could have made.");
            }

            if (string.IsNullOrWhiteSpace(x.Name) || x.Name.Length > FileEndpoints.MaxName || x.Week is < 1 or > FileEndpoints.MaxWeek || x.PageCount < 1 || x.CurrentPage < 0 || x.Size < 0)
            {
                v.Add("file", $"File {x.Id} has a name, week, page or size that is not valid.");
            }
        }

        var ids = f.Files.Select(x => x.Id).ToHashSet();
        foreach (var h in f.Highlights)
        {
            if (!ids.Contains(h.FileId) || h.Page < 1 || string.IsNullOrEmpty(h.Text) || h.Text.Length > FileEndpoints.MaxHighlight || !FileEndpoints.ValidPosition(h.Position))
            {
                v.Add("file", $"Highlight {h.Id} is not valid or points at a file that is not in the export.");
            }
        }
    }

    /// <summary>
    /// Writes the Dojo rows back. The caller has already cleared days, check-ins, dead links, settings and progress.
    /// Catalog (seed) items belong to the catalog, which refreshes them on start; user items are replaced by the file's.
    /// </summary>
    private static async Task RestoreDojoAsync(NoxynDbContext db, DojoPart d, HashSet<int> noteIds)
    {
        var itemIds = d.Items.Select(i => i.Id).ToList();
        await db.DojoItems.Where(i => i.Source != "seed" && !itemIds.Contains(i.Id)).ExecuteDeleteAsync();
        var careerIds = d.CareerItems.Select(i => i.Id).ToList();
        await db.CareerItems.Where(i => i.Source != "seed" && !careerIds.Contains(i.Id)).ExecuteDeleteAsync();
        await Upsert(db, db.DojoItems, d.Items, i => i.Id, i => i.Source);
        await Upsert(db, db.CareerItems, d.CareerItems, i => i.Id, i => i.Source);

        // A check-in can point at a note the file does not have. Keep the check-in, drop the link (as focus does for tasks).
        foreach (var c in d.CheckIns.Where(c => c.NoteId is { } id && !noteIds.Contains(id)))
        {
            c.NoteId = null;
        }

        foreach (var day in d.Days)
        {
            day.Items = [];
        }

        db.DojoDays.AddRange(d.Days);
        db.DojoDayItems.AddRange(d.DayItems);
        db.DojoCheckIns.AddRange(d.CheckIns);
        db.DojoDeadLinks.AddRange(d.DeadLinks);
        db.DojoSettings.AddRange(d.Settings.Count > 0 ? d.Settings : [new DojoSettings()]);
        db.CareerProgress.AddRange(d.Progress);
    }

    private static async Task Upsert<T>(NoxynDbContext db, DbSet<T> set, List<T> rows, Func<T, string> id, Func<T, string> source) where T : class
    {
        var existing = (await set.ToListAsync()).ToDictionary(id);
        foreach (var row in rows)
        {
            if (!existing.TryGetValue(id(row), out var current))
            {
                set.Add(row);
            }
            else if (source(current) != "seed" || source(row) != "seed")
            {
                db.Entry(current).CurrentValues.SetValues(row);
            }
        }
    }

    /// <summary>
    /// Everything a restore needs to succeed in one go: every list present, ids unique and positive, course codes
    /// from the seed, and every reference pointing at a row in the same file. Errors are keyed "file".
    /// </summary>
    private static async Task<Validator> ValidateAsync(ExportFile f, NoxynDbContext db)
    {
        var v = Validate(f);
        if (v.IsValid && DojoPart.In(f))
        {
            var seedItems = await db.DojoItems.Where(i => i.Source == "seed").Select(i => i.Id).ToListAsync();
            var seedCareer = await db.CareerItems.Where(i => i.Source == "seed").Select(i => i.Id).ToListAsync();
            ValidateDojo(v, f, seedItems, seedCareer);
        }

        return v;
    }

    /// <summary>Every Dojo list present, ids unique, and every challenge or Career item known to the file or the catalog.</summary>
    private static void ValidateDojo(Validator v, ExportFile f, List<string> seedItems, List<string> seedCareer)
    {
        if (f.DojoItems is null || f.DojoDays is null || f.DojoDayItems is null || f.DojoCheckIns is null
            || f.DojoSettings is null || f.DojoDeadLinks is null || f.CareerItems is null || f.CareerProgress is null)
        {
            v.Add("file", "The Dojo part is incomplete: it needs dojoItems, dojoDays, dojoDayItems, dojoCheckIns, dojoSettings, dojoDeadLinks, careerItems and careerProgress, or none of them.");
            return;
        }

        if (f.DojoItems.Contains(null!) || f.DojoDays.Contains(null!) || f.DojoDayItems.Contains(null!) || f.DojoCheckIns.Contains(null!)
            || f.DojoSettings.Contains(null!) || f.DojoDeadLinks.Contains(null!) || f.CareerItems.Contains(null!) || f.CareerProgress.Contains(null!))
        {
            v.Add("file", "The lists must not contain empty (null) items.");
            return;
        }

        void Unique(string what, IEnumerable<string> keys)
        {
            var list = keys.ToList();
            if (list.Any(string.IsNullOrWhiteSpace) || list.Distinct(StringComparer.Ordinal).Count() != list.Count)
            {
                v.Add("file", $"{what} must be filled in and unique.");
            }
        }

        void Ids(string what, IEnumerable<int> ids) => Unique($"{what} ids", ids.Select(id => id > 0 ? id.ToString() : ""));

        Unique("Dojo item ids", f.DojoItems.Select(i => i.Id));
        Unique("Career item ids", f.CareerItems.Select(i => i.Id));
        Ids("Dojo day", f.DojoDays.Select(d => d.Id));
        Unique("Dojo day dates", f.DojoDays.Select(d => d.Date));
        Ids("Dojo day item", f.DojoDayItems.Select(i => i.Id));
        Ids("Dojo check-in", f.DojoCheckIns.Select(c => c.Id));
        Ids("Dojo dead link", f.DojoDeadLinks.Select(d => d.Id));
        Unique("Career progress item ids", f.CareerProgress.Select(p => p.ItemId));
        if (f.DojoSettings.Count > 1)
        {
            v.Add("file", "There can be only one set of Dojo settings.");
        }

        var items = f.DojoItems.Select(i => i.Id).Concat(seedItems).ToHashSet(StringComparer.Ordinal);
        var career = f.CareerItems.Select(i => i.Id).Concat(seedCareer).ToHashSet(StringComparer.Ordinal);
        var days = f.DojoDays.Select(d => d.Id).ToHashSet();
        void Item(string what, string itemId)
        {
            if (!items.Contains(itemId))
            {
                v.Add("file", $"{what} points at challenge '{itemId}', which is not in the file or the catalog.");
            }
        }

        foreach (var i in f.DojoDayItems)
        {
            Item($"Dojo day item {i.Id}", i.ItemId);
            if (!days.Contains(i.DayId))
            {
                v.Add("file", $"Dojo day item {i.Id} points at day {i.DayId}, which is not in the file.");
            }
        }

        foreach (var c in f.DojoCheckIns)
        {
            Item($"Dojo check-in {c.Id}", c.ItemId);
        }

        foreach (var d in f.DojoDeadLinks)
        {
            Item($"Dojo dead link {d.Id}", d.ItemId);
        }

        foreach (var p in f.CareerProgress.Where(p => !career.Contains(p.ItemId)))
        {
            v.Add("file", $"Career progress points at '{p.ItemId}', which is not in the file or the catalog.");
        }

        // The Dojo pages parse these dates and trust these values, so a bad one must stop the restore, not break a page after it.
        void Date(string what, string? value, bool required)
        {
            if (value is null ? required : !DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out _))
            {
                v.Add("file", value is null ? $"{what} has no date." : $"{what} has the date '{value}'; dates are written yyyy-MM-dd.");
            }
        }

        void OneOf(string what, string value, string[] allowed)
        {
            if (!allowed.Contains(value))
            {
                v.Add("file", $"{what} has the status '{value}'; it must be one of: {string.Join(", ", allowed)}.");
            }
        }

        foreach (var d in f.DojoDays)
        {
            Date($"Dojo day {d.Id}", d.Date, required: true);
        }

        foreach (var c in f.DojoCheckIns)
        {
            Date($"Dojo check-in {c.Id}", c.Date, required: true);
            OneOf($"Dojo check-in {c.Id}", c.Status, DojoVocab.Statuses);
        }

        foreach (var p in f.CareerProgress)
        {
            OneOf($"Career progress for '{p.ItemId}'", p.Status, DojoVocab.CareerStatuses);
            Date($"Career progress for '{p.ItemId}'", p.StartedOn, required: false);
            Date($"Career progress for '{p.ItemId}'", p.EarnedOn, required: false);
        }

        // The same rules as PUT /api/dojo/settings.
        foreach (var s in f.DojoSettings)
        {
            if (s.ChallengeCount is < 1 or > 5)
            {
                v.Add("file", "Dojo challenges per day must be between 1 and 5.");
            }

            if (s.WeekdayMap is not { Count: 7 } map || map.Any(e => !DojoVocab.Categories.Contains(e) && !DojoEndpoints.WeekdayRules.Contains(e)))
            {
                v.Add("file", $"The Dojo weekday map needs 7 entries, Monday first, each a category or one of: {string.Join(", ", DojoEndpoints.WeekdayRules)}.");
            }
        }
    }

    private static bool IsJsonObject(string? text)
    {
        try
        {
            using var document = JsonDocument.Parse(text ?? "");
            return document.RootElement.ValueKind == JsonValueKind.Object;
        }
        catch (JsonException)
        {
            return false;
        }
    }

    private static Validator Validate(ExportFile f)
    {
        var v = new Validator();
        if (f.Courses is null || f.Tasks is null || f.Schedule is null || f.Notes is null || f.ReviewCards is null || f.Focus is null)
        {
            v.Add("file", "This is not a Noxyn export: it needs courses, tasks, schedule, notes, reviewCards and focus.");
            return v;
        }

        if (f.Courses.Contains(null!) || f.Tasks.Contains(null!) || f.Schedule.Contains(null!) || f.Notes.Contains(null!) || f.ReviewCards.Contains(null!) || f.Focus.Contains(null!)
            || f.TaskImports?.Contains(null!) == true || f.Absences?.Contains(null!) == true || f.AbsenceLimits?.Contains(null!) == true
            || f.CourseLinks?.Contains(null!) == true || f.ExamNotes?.Contains(null!) == true)
        {
            v.Add("file", "The lists must not contain empty (null) items.");
            return v;
        }

        var codes = CourseSeed.All.Select(c => c.Code).ToHashSet(StringComparer.Ordinal);
        void Course(string what, string? code, bool required)
        {
            if (code is null ? required : !codes.Contains(code))
            {
                v.Add("file", $"{what} has an unknown course code '{code}'.");
            }
        }

        void Ids(string what, IEnumerable<int> ids)
        {
            var list = ids.ToList();
            if (list.Any(id => id <= 0) || list.Distinct().Count() != list.Count)
            {
                v.Add("file", $"{what} ids must be positive and unique.");
            }
        }

        foreach (var c in f.Courses)
        {
            CourseEndpoints.ValidateLook(v, "file", "file", c.Mark, c.Color);
        }

        Ids("Task", f.Tasks.Select(t => t.Id));
        Ids("Schedule", f.Schedule.Select(s => s.Id));
        Ids("Note", f.Notes.Select(n => n.Id));
        Ids("Focus session", f.Focus.Select(s => s.Id));

        foreach (var t in f.Tasks)
        {
            Course($"Task {t.Id}", t.CourseCode, required: false);
            if (string.IsNullOrWhiteSpace(t.Title))
            {
                v.Add("file", $"Task {t.Id} has no title.");
            }

            TaskEndpoints.Estimate(v, "file", $"Task {t.Id}'s estimate", t.EstimateMinutes);
        }

        foreach (var s in f.Schedule)
        {
            Course($"Schedule slot {s.Id}", s.CourseCode, required: true);
            if (s.DayOfWeek is < 0 or > 6)
            {
                v.Add("file", $"Schedule slot {s.Id} has day {s.DayOfWeek}; days run from 0 (Sunday) to 6 (Saturday).");
            }

            if (s.StartDate is { } first && s.EndDate is { } last && last < first)
            {
                v.Add("file", $"Schedule slot {s.Id} ends before it starts.");
            }
        }

        foreach (var n in f.Notes)
        {
            Course($"Note {n.Id}", n.CourseCode, required: true);
        }

        var noteIds = f.Notes.Select(n => n.Id).ToHashSet();
        if (f.ReviewCards.Select(c => c.CardKey).Distinct(StringComparer.Ordinal).Count() != f.ReviewCards.Count)
        {
            v.Add("file", "Review card keys must be unique.");
        }

        foreach (var c in f.ReviewCards.Where(c => !(c.Kind == "card" || (c.Kind is "code" or "trace" && IsJsonObject(c.Payload)))))
        {
            v.Add("file", $"Review card {c.CardKey} is not a card, a code question or a trace question.");
        }

        foreach (var c in f.ReviewCards.Where(c => !noteIds.Contains(c.NoteId)))
        {
            v.Add("file", $"Review card {c.CardKey} points at note {c.NoteId}, which is not in the file.");
        }

        foreach (var s in f.Focus)
        {
            Course($"Focus session {s.Id}", s.CourseCode, required: false);
        }

        if (f.TaskImports is { } imports)
        {
            Ids("Imported item", imports.Select(i => i.Id));
            if (imports.Any(i => string.IsNullOrWhiteSpace(i.ExternalId)) || imports.DistinctBy(i => (i.Source, i.ExternalId)).Count() != imports.Count)
            {
                v.Add("file", "Imported items must have an external id, unique within their source.");
            }
        }

        Ids("Absence", (f.Absences ?? []).Select(a => a.Id));
        if ((f.Absences ?? []).Any(a => a.CourseCode == "DOJO") || (f.AbsenceLimits ?? []).Any(l => l.CourseCode == "DOJO"))
        {
            v.Add("file", "Dojo is not a class, so it cannot have absences or an absence limit.");
        }

        foreach (var a in f.Absences ?? [])
        {
            Course($"Absence {a.Id}", a.CourseCode, required: true);
            if (a.Hours is not (> 0 and <= 24))
            {
                v.Add("file", $"Absence {a.Id} has {a.Hours} hours; it must be more than 0 and at most 24.");
            }
        }

        foreach (var l in f.AbsenceLimits ?? [])
        {
            Course("An absence limit", l.CourseCode, required: true);
            if (l.Percent is not (>= 0 and <= 100) || l.ClassHours is not (null or (> 0 and <= 1000)))
            {
                v.Add("file", $"The absence limit of {l.CourseCode} is out of range.");
            }
        }

        if (f.AbsenceLimits is { } all && all.DistinctBy(l => l.CourseCode).Count() != all.Count)
        {
            v.Add("file", "Each course can have only one absence limit.");
        }

        Ids("Course link", (f.CourseLinks ?? []).Select(l => l.Id));
        foreach (var l in f.CourseLinks ?? [])
        {
            Course($"Course link {l.Id}", l.CourseCode, required: true);
            if (string.IsNullOrWhiteSpace(l.Title) || !CourseLinkEndpoints.IsWebAddress(l.Url))
            {
                v.Add("file", $"Course link {l.Id} needs a title and an http or https address.");
            }
        }

        var taskIds = f.Tasks.Select(t => t.Id).ToHashSet();
        var examNotes = f.ExamNotes ?? [];
        if (examNotes.Any(e => !taskIds.Contains(e.TaskId) || !noteIds.Contains(e.NoteId)) || examNotes.DistinctBy(e => (e.TaskId, e.NoteId)).Count() != examNotes.Count)
        {
            v.Add("file", "Exam notes must each link a task and a note that are in the file, once.");
        }

        if (f.Semester is { StartDate: { } start, EndDate: { } end } && end < start)
        {
            v.Add("file", "The semester ends before it starts.");
        }

        v.MaxLength("file", "The semester name", f.Semester?.Name?.Trim(), SemesterEndpoints.MaxName);
        ValidateFiles(v, f, codes);

        return v;
    }
}
