using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Review;

namespace Noxyn.Api.Tests;

public class ReviewBackfillTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Notes_saved_before_review_cards_existed_get_cards_once_and_keep_progress()
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
        var now = new DateTime(2026, 12, 15, 0, 0, 0, DateTimeKind.Utc);
        db.Notes.Add(new Note { CourseCode = "CMSC 141", Title = "old", Body = "Q: DFA?\nA: machine", CreatedAt = now, UpdatedAt = now });
        await db.SaveChangesAsync();

        await CardSync.SyncAllAsync(db, now);
        var card = await db.ReviewCards.SingleAsync();
        Assert.Equal(1, card.Box);
        Assert.Equal(now, card.DueAt);

        card.Box = 3;
        await db.SaveChangesAsync();
        await CardSync.SyncAllAsync(db, now.AddDays(1));
        Assert.Equal(3, (await db.ReviewCards.AsNoTracking().SingleAsync()).Box);
    }
}
