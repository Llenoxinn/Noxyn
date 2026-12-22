using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

/// <summary>The semester's first and last day, as Manila dates "yyyy-MM-dd", and its name. Any may be null.</summary>
public sealed record SemesterDates(DateOnly? StartDate, DateOnly? EndDate, string? Name = null);

public static class SemesterEndpoints
{
    public const int MaxName = 80;

    public static void MapSemesterEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/semester", async (NoxynDbContext db) => Results.Ok(await GetAsync(db)));

        app.MapPut("/api/semester", async (SemesterDates input, NoxynDbContext db) =>
        {
            var v = new Validator();
            input = input with { Name = string.IsNullOrWhiteSpace(input.Name) ? null : input.Name.Trim() };
            DateRange(v, input.StartDate, input.EndDate, "The semester must end on or after its first day.");
            v.MaxLength("name", "Name", input.Name, MaxName);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            await SaveAsync(db, input);
            await db.SaveChangesAsync();
            return Results.Ok(input);
        });
    }

    public static async Task<SemesterDates> GetAsync(NoxynDbContext db)
    {
        var row = await db.Semesters.AsNoTracking().FirstOrDefaultAsync();
        return new SemesterDates(row?.StartDate, row?.EndDate, row?.Name);
    }

    /// <summary>Upserts the single semester row. The caller saves.</summary>
    public static async Task SaveAsync(NoxynDbContext db, SemesterDates dates)
    {
        var row = await db.Semesters.FindAsync(Semester.SingletonId);
        if (row is null)
        {
            row = new Semester();
            db.Semesters.Add(row);
        }

        row.StartDate = dates.StartDate;
        row.EndDate = dates.EndDate;
        row.Name = string.IsNullOrWhiteSpace(dates.Name) ? null : dates.Name.Trim();
    }

    /// <summary>Adds an "endDate" error when both dates are set and the end is before the start.</summary>
    public static void DateRange(Validator v, DateOnly? start, DateOnly? end, string message)
    {
        if (start is { } s && end is { } e && e < s)
        {
            v.Add("endDate", message);
        }
    }
}
