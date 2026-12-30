using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;

namespace Noxyn.Api.Endpoints;

public static class ExportEndpoints
{
    public static void MapExportEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/export", async (NoxynDbContext db, TimeProvider clock, HttpContext http) =>
        {
            var courses = (await db.Courses.AsNoTracking().ToListAsync())
                .OrderBy(c => Array.FindIndex(CourseSeed.All, s => s.Code == c.Code))
                .ToList();
            var tasks = await db.Tasks.AsNoTracking().OrderBy(t => t.Id).ToListAsync();
            var schedule = await db.ScheduleSlots.AsNoTracking().OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime).ToListAsync();
            var notes = await db.Notes.AsNoTracking().OrderBy(n => n.Id).ToListAsync();

            var reviewCards = await db.ReviewCards.AsNoTracking().OrderBy(c => c.NoteId).ThenBy(c => c.CardKey).ToListAsync();
            var focus = await db.FocusSessions.AsNoTracking().OrderBy(f => f.Id).ToListAsync();
            var semester = await SemesterEndpoints.GetAsync(db);
            var taskImports = await db.TaskImports.AsNoTracking().OrderBy(i => i.Id).ToListAsync();
            var absences = await db.Absences.AsNoTracking().OrderBy(a => a.Id).ToListAsync();
            var absenceLimits = await db.AbsenceLimits.AsNoTracking().OrderBy(l => l.CourseCode).ToListAsync();
            var courseLinks = await db.CourseLinks.AsNoTracking().OrderBy(l => l.Id).ToListAsync();
            // A deleted task is left out of the export, so its chosen notes are too.
            var taskIds = tasks.Select(t => t.Id).ToHashSet();
            var examNotes = (await db.ExamNotes.AsNoTracking().OrderBy(e => e.TaskId).ThenBy(e => e.NoteId).ToListAsync()).Where(e => taskIds.Contains(e.TaskId)).ToList();
            var dojoItems = await db.DojoItems.AsNoTracking().OrderBy(i => i.Id).ToListAsync();
            var dojoDays = await db.DojoDays.AsNoTracking().OrderBy(d => d.Date).ToListAsync();
            var dojoDayItems = await db.DojoDayItems.AsNoTracking().OrderBy(i => i.Id).ToListAsync();
            var dojoCheckIns = await db.DojoCheckIns.AsNoTracking().OrderBy(c => c.Id).ToListAsync();
            var dojoSettings = await db.DojoSettings.AsNoTracking().ToListAsync();
            var dojoDeadLinks = await db.DojoDeadLinks.AsNoTracking().OrderBy(d => d.Id).ToListAsync();
            var careerItems = await db.CareerItems.AsNoTracking().OrderBy(i => i.Id).ToListAsync();
            var careerProgress = await db.CareerProgress.AsNoTracking().OrderBy(p => p.ItemId).ToListAsync();

            var files = await db.Files.AsNoTracking().OrderBy(f => f.Id).ToListAsync();
            var highlights = await db.Highlights.AsNoTracking().OrderBy(h => h.Id).ToListAsync();

            // The owner lives in Asia/Manila (UTC+8, no DST), so name the file by the Manila date.
            var date = clock.GetUtcNow().AddHours(8).ToString("yyyy-MM-dd");
            http.Response.Headers.ContentDisposition = $"attachment; filename=\"noxyn-export-{date}.json\"";

            return Results.Ok(new { courses, tasks, schedule, notes, reviewCards, focus, semester, dojoItems, dojoDays, dojoDayItems, dojoCheckIns, dojoSettings, dojoDeadLinks, careerItems, careerProgress, files, highlights, taskImports, absences, absenceLimits, courseLinks, examNotes });
        });
    }
}
