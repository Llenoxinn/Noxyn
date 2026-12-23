using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Review;

namespace Noxyn.Api.Endpoints;

public record ReviewInput(string? Result);

public record ReviewCardDto(string CardKey, int NoteId, string NoteTitle, string CourseCode, string Question, string Answer, int Box, DateTime DueAt);

public record CourseDue(string CourseCode, int Due);

/// <summary>Boxes counts every card, due or not, in Leitner boxes 1 to 5.</summary>
public record ReviewStats(int Total, List<CourseDue> ByCourse, DateTime? NextDueAt, int[] Boxes);

public static class ReviewEndpoints
{
    public static void MapReviewEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/review");

        group.MapGet("/due", async (NoxynDbContext db, TimeProvider clock, string? courseCode) =>
        {
            var now = clock.GetUtcNow().UtcDateTime;
            var query = Cards(db).Where(x => x.Card.DueAt <= now);
            if (!string.IsNullOrEmpty(courseCode))
            {
                query = query.Where(x => x.Note.CourseCode == courseCode);
            }

            var rows = await query.ToListAsync();
            return rows.OrderBy(x => x.Card.DueAt).ThenBy(x => x.Card.CardKey, StringComparer.Ordinal).Select(x => ToDto(x.Card, x.Note));
        });

        group.MapGet("/stats", async (NoxynDbContext db, TimeProvider clock) =>
        {
            var now = clock.GetUtcNow().UtcDateTime;
            var rows = await Cards(db).ToListAsync();
            var due = rows.Where(r => r.Card.DueAt <= now).ToList();
            var byCourse = due.GroupBy(r => r.Note.CourseCode)
                .Select(g => new CourseDue(g.Key, g.Count()))
                .OrderBy(c => Array.FindIndex(CourseSeed.All, s => s.Code == c.CourseCode))
                .ToList();
            DateTime? next = rows.Where(r => r.Card.DueAt > now).Select(r => (DateTime?)r.Card.DueAt).Min();
            var boxes = Enumerable.Range(1, 5).Select(box => rows.Count(r => r.Card.Box == box)).ToArray();
            return new ReviewStats(due.Count, byCourse, next, boxes);
        });

        group.MapPost("/{cardKey}", async (string cardKey, ReviewInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            if (input.Result is not ("again" or "good"))
            {
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["result"] = ["Result must be 'again' or 'good'."] });
            }

            var card = await db.ReviewCards.FindAsync(cardKey);
            if (card is null)
            {
                return Results.NotFound();
            }

            (card.Box, card.DueAt) = Leitner.Review(card.Box, input.Result == "good", clock.GetUtcNow().UtcDateTime);
            await db.SaveChangesAsync();
            var note = await db.Notes.AsNoTracking().FirstAsync(n => n.Id == card.NoteId);
            return Results.Ok(ToDto(card, note));
        });
    }

    private static IQueryable<CardRow> Cards(NoxynDbContext db)
        => db.ReviewCards.AsNoTracking().Join(db.Notes.AsNoTracking(), c => c.NoteId, n => n.Id, (c, n) => new CardRow { Card = c, Note = n });

    private static ReviewCardDto ToDto(ReviewCard c, Note n)
        => new(c.CardKey, n.Id, n.Title, n.CourseCode, c.Question, c.Answer, c.Box, c.DueAt);

    private sealed class CardRow
    {
        public required ReviewCard Card { get; init; }
        public required Note Note { get; init; }
    }
}
