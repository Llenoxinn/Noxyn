using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Review;

public static class CardSync
{
    /// <summary>
    /// Makes a note's stored cards match its body: new questions get a box-1 card due now, existing ones keep
    /// their box and due date (only the text updates), removed pairs are deleted. Does not save.
    /// </summary>
    public static async Task SyncAsync(NoxynDbContext db, Note note, DateTime now)
    {
        var parsed = new Dictionary<string, ParsedCard>();
        foreach (var card in CardParser.Parse(note.Body))
        {
            parsed.TryAdd(CardParser.CardKey(note.Id, card.Question), card);
        }

        var existing = await db.ReviewCards.Where(c => c.NoteId == note.Id).ToListAsync();
        foreach (var card in existing)
        {
            if (parsed.Remove(card.CardKey, out var kept))
            {
                card.Question = kept.Question;
                card.Answer = kept.Answer;
            }
            else
            {
                db.ReviewCards.Remove(card);
            }
        }

        foreach (var (key, card) in parsed)
        {
            db.ReviewCards.Add(new ReviewCard { CardKey = key, NoteId = note.Id, Question = card.Question, Answer = card.Answer, Box = 1, DueAt = now });
        }
    }
}
