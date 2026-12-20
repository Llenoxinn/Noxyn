using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Review;

namespace Noxyn.Api.Endpoints;

/// <summary>The JSON that GET /api/export writes. Courses are fixed data (P8), so a restore reads them but never changes them.</summary>
public sealed record ExportFile(
    List<Course>? Courses,
    List<TaskItem>? Tasks,
    List<ScheduleSlot>? Schedule,
    List<Note>? Notes,
    List<ReviewCard>? ReviewCards,
    List<FocusSession>? Focus,
    SemesterDates? Semester = null);

public sealed record RestoreCounts(int Tasks, int Schedule, int Notes, int ReviewCards, int Focus);

public static class RestoreEndpoints
{
    public static void MapRestoreEndpoints(this IEndpointRouteBuilder app)
    {
        // Checks the file and counts what it holds. Changes nothing.
        app.MapPost("/api/restore/preview", (ExportFile file) =>
        {
            var v = Validate(file);
            return v.IsValid ? Results.Ok(Count(file)) : v.ToResult();
        });

        // Backs up the database, then replaces tasks, schedule, notes, review cards, focus sessions and the semester in one transaction.
        app.MapPost("/api/restore", async (ExportFile file, NoxynDbContext db, DatabaseBackup backup, TimeProvider clock) =>
        {
            var v = Validate(file);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var backupFile = backup.RunBeforeRestore((SqliteConnection)db.Database.GetDbConnection());

            await using var tx = await db.Database.BeginTransactionAsync();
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

            db.Tasks.AddRange(file.Tasks!);
            db.ScheduleSlots.AddRange(file.Schedule!);
            db.Notes.AddRange(file.Notes!);
            db.ReviewCards.AddRange(file.ReviewCards!);
            db.FocusSessions.AddRange(file.Focus!);
            await SemesterEndpoints.SaveAsync(db, file.Semester ?? new SemesterDates(null, null));
            await db.SaveChangesAsync();

            // Cards in the file keep their progress; this only fills in cards for notes whose Q:/A: pairs have none.
            await CardSync.SyncAllAsync(db, clock.GetUtcNow().UtcDateTime);
            await tx.CommitAsync();

            return Results.Ok(new { restored = Count(file), backup = Path.GetFileName(backupFile) });
        });
    }

    private static RestoreCounts Count(ExportFile f)
        => new(f.Tasks!.Count, f.Schedule!.Count, f.Notes!.Count, f.ReviewCards!.Count, f.Focus!.Count);

    /// <summary>
    /// Everything a restore needs to succeed in one go: every list present, ids unique and positive, course codes
    /// from the seed, and every reference pointing at a row in the same file. Errors are keyed "file".
    /// </summary>
    private static Validator Validate(ExportFile f)
    {
        var v = new Validator();
        if (f.Courses is null || f.Tasks is null || f.Schedule is null || f.Notes is null || f.ReviewCards is null || f.Focus is null)
        {
            v.Add("file", "This is not a Noxyn export: it needs courses, tasks, schedule, notes, reviewCards and focus.");
            return v;
        }

        if (f.Tasks.Contains(null!) || f.Schedule.Contains(null!) || f.Notes.Contains(null!) || f.ReviewCards.Contains(null!) || f.Focus.Contains(null!))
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

        foreach (var c in f.ReviewCards.Where(c => !noteIds.Contains(c.NoteId)))
        {
            v.Add("file", $"Review card {c.CardKey} points at note {c.NoteId}, which is not in the file.");
        }

        foreach (var s in f.Focus)
        {
            Course($"Focus session {s.Id}", s.CourseCode, required: false);
        }

        if (f.Semester is { StartDate: { } start, EndDate: { } end } && end < start)
        {
            v.Add("file", "The semester ends before it starts.");
        }

        return v;
    }
}
