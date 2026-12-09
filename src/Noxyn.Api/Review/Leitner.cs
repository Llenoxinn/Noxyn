namespace Noxyn.Api.Review;

/// <summary>Leitner boxes 1 to 5. "Good" moves up a box (capped); "again" goes back to box 1, due now.</summary>
public static class Leitner
{
    public const int MaxBox = 5;

    private static readonly int[] IntervalDays = [1, 2, 4, 8, 16];

    public static int IntervalFor(int box) => IntervalDays[Math.Clamp(box, 1, MaxBox) - 1];

    public static (int Box, DateTime DueAt) Review(int box, bool good, DateTime now)
    {
        if (!good)
        {
            return (1, now);
        }

        var next = Math.Min(box + 1, MaxBox);
        return (next, now.AddDays(IntervalFor(next)));
    }
}
