using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Review;

public static class CardSync
{
    /// <summary>
    /// Creates cards for notes written before review cards existed. Runs at startup; cards that already
    /// exist keep their box and due date.
    /// </summary>
    public static async Task SyncAllAsync(NoxynDbContext db, DateTime now)
    {
        foreach (var note in await db.Notes.AsNoTracking().Where(n => n.Body.Contains("Q:") || n.Body.Contains("review ")).ToListAsync())
        {
            await SyncAsync(db, note, now);
        }

        await db.SaveChangesAsync();
    }

    /// <summary>
    /// Makes a note's stored cards match its body: new questions get a box-1 card due now, existing ones keep
    /// their box and due date (only the text updates), removed pairs are deleted. A block that cannot be read keeps the
    /// card it had, as it was: the one with its title and kind, or every unclaimed code and trace card when it is unclear
    /// which question it is. Does not save.
    /// </summary>
    public static async Task SyncAsync(NoxynDbContext db, Note note, DateTime now)
    {
        var parsed = new Dictionary<string, ParsedCard>();
        var read = CardParser.Read(note.Body);
        foreach (var card in read.Cards)
        {
            parsed.TryAdd(CardParser.CardKey(note.Id, card.Title ?? card.Question, card.Nth), card);
        }

        var unclear = read.Broken.Any(b => b.Title is null);
        var held = read.Broken.Where(b => b.Title is not null).ToLookup(b => CardParser.CardKey(note.Id, b.Title!, b.Nth), b => b.Kind);

        var existing = await db.ReviewCards.Where(c => c.NoteId == note.Id).ToListAsync();
        foreach (var card in existing)
        {
            if (parsed.Remove(card.CardKey, out var kept))
            {
                card.Question = kept.Question;
                card.Answer = kept.Answer;
                card.Kind = kept.Kind;
                card.Payload = kept.Payload;
            }
            else if (card.Kind == "card" || !(unclear || held[card.CardKey].Any(kind => kind is null || kind == card.Kind)))
            {
                db.ReviewCards.Remove(card);
            }
        }

        foreach (var (key, card) in parsed)
        {
            db.ReviewCards.Add(new ReviewCard { CardKey = key, NoteId = note.Id, Question = card.Question, Answer = card.Answer, Kind = card.Kind, Payload = card.Payload, Box = 1, DueAt = now });
        }
    }
}
