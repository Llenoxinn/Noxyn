using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public sealed record ExamNotesInput(List<int>? NoteIds);

/// <summary>Everything exam mode shows: the exam, the chosen notes, their due cards, the time studied and suggested blocks.</summary>
public sealed record ExamPlan(TaskItem Task, List<int> NoteIds, int Cards, List<ReviewCardDto> DueCards, int FocusMinutes, List<FocusBlock> Blocks);

public static class ExamEndpoints
{
    public static void MapExamEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/exams/{taskId:int}");

        group.MapGet("/", async (int taskId, NoxynDbContext db, TimeProvider clock) =>
            await ExamAsync(db, taskId) is { } task ? Results.Ok(await PlanAsync(db, task, clock)) : Results.NotFound());

        group.MapPut("/notes", async (int taskId, ExamNotesInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            if (await ExamAsync(db, taskId) is not { } task)
            {
                return Results.NotFound();
            }

            var ids = (input.NoteIds ?? []).Distinct().ToList();
            var v = new Validator();
            if (await db.Notes.CountAsync(n => ids.Contains(n.Id)) != ids.Count)
            {
                v.Add("noteIds", "One of the chosen notes does not exist any more.");
                return v.ToResult();
            }

            var current = await db.ExamNotes.Where(e => e.TaskId == taskId).ToListAsync();
            db.ExamNotes.RemoveRange(current.Where(e => !ids.Contains(e.NoteId)));
            db.ExamNotes.AddRange(ids.Except(current.Select(e => e.NoteId)).Select(id => new ExamNote { TaskId = taskId, NoteId = id }));
            await db.SaveChangesAsync();
            return Results.Ok(await PlanAsync(db, task, clock));
        });
    }

    private static Task<TaskItem?> ExamAsync(NoxynDbContext db, int id)
        => db.Tasks.AsNoTracking().FirstOrDefaultAsync(t => t.Id == id && t.Type == TaskType.Exam);

    private static async Task<ExamPlan> PlanAsync(NoxynDbContext db, TaskItem task, TimeProvider clock)
    {
        var now = clock.GetUtcNow().UtcDateTime;
        var noteIds = await db.ExamNotes.Where(e => e.TaskId == task.Id).Select(e => e.NoteId).OrderBy(id => id).ToListAsync();
        var notes = await db.Notes.AsNoTracking().Where(n => noteIds.Contains(n.Id)).ToDictionaryAsync(n => n.Id);
        var cards = await db.ReviewCards.AsNoTracking().Where(c => noteIds.Contains(c.NoteId)).ToListAsync();
        var due = cards.Where(c => c.DueAt <= now)
            .OrderBy(c => c.DueAt).ThenBy(c => c.CardKey, StringComparer.Ordinal)
            .Select(c => ReviewEndpoints.ToDto(c, notes[c.NoteId]))
            .ToList();
        var sessions = await db.FocusSessions.AsNoTracking().Where(f => f.TaskId == task.Id).ToListAsync();

        var semester = await SemesterEndpoints.GetAsync(db);
        var classes = new ClassCalendar(await db.ScheduleSlots.AsNoTracking().ToListAsync(), semester.StartDate, semester.EndDate);
        var blocks = task.DueAt is { } exam ? ExamBlocks.Suggest(now, exam, classes) : [];
        return new ExamPlan(task, noteIds, cards.Count, due, FocusStats.Compute(sessions).TotalMinutes, blocks);
    }
}
