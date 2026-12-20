using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public record ScheduleSlotInput(
    string? CourseCode,
    int? DayOfWeek,
    string? StartTime,
    string? EndTime,
    string? Room,
    SlotKind? Kind,
    DateOnly? StartDate = null,
    DateOnly? EndDate = null);

public static partial class ScheduleEndpoints
{
    [GeneratedRegex(@"^([01]\d|2[0-3]):[0-5]\d$")]
    private static partial Regex TimeFormat();

    public static void MapScheduleEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/schedule");

        group.MapGet("/", async (NoxynDbContext db) =>
            await db.ScheduleSlots.AsNoTracking()
                .OrderBy(s => s.DayOfWeek).ThenBy(s => s.StartTime).ThenBy(s => s.Id)
                .ToListAsync());

        group.MapPost("/", async (ScheduleSlotInput input, NoxynDbContext db) =>
        {
            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var slot = new ScheduleSlot { CourseCode = input.CourseCode!, StartTime = input.StartTime!, EndTime = input.EndTime! };
            Apply(slot, input);
            db.ScheduleSlots.Add(slot);
            await db.SaveChangesAsync();
            return Results.Created($"/api/schedule/{slot.Id}", slot);
        });

        group.MapPut("/{id:int}", async (int id, ScheduleSlotInput input, NoxynDbContext db) =>
        {
            var slot = await db.ScheduleSlots.FindAsync(id);
            if (slot is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            Apply(slot, input);
            await db.SaveChangesAsync();
            return Results.Ok(slot);
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db) =>
        {
            var slot = await db.ScheduleSlots.FindAsync(id);
            if (slot is null)
            {
                return Results.NotFound();
            }

            db.ScheduleSlots.Remove(slot);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static async Task<Validator> ValidateAsync(NoxynDbContext db, ScheduleSlotInput input)
    {
        var v = new Validator();
        await v.CourseCodeAsync(db, input.CourseCode, required: true);
        v.MaxLength("room", "Room", input.Room?.Trim(), 60);

        if (input.DayOfWeek is null or < 0 or > 6)
        {
            v.Add("dayOfWeek", "Day of week must be 0 (Sunday) to 6 (Saturday).");
        }

        if (input.Kind is null)
        {
            v.Add("kind", "Kind is required.");
        }

        var startOk = input.StartTime is not null && TimeFormat().IsMatch(input.StartTime);
        var endOk = input.EndTime is not null && TimeFormat().IsMatch(input.EndTime);
        if (!startOk)
        {
            v.Add("startTime", "Start time must be HH:mm.");
        }

        if (!endOk)
        {
            v.Add("endTime", "End time must be HH:mm.");
        }

        // Zero-padded HH:mm strings compare correctly as text.
        if (startOk && endOk && string.CompareOrdinal(input.EndTime, input.StartTime) <= 0)
        {
            v.Add("endTime", "End time must be after start time.");
        }

        SemesterEndpoints.DateRange(v, input.StartDate, input.EndDate, "The last class must be on or after the first.");
        return v;
    }

    private static void Apply(ScheduleSlot slot, ScheduleSlotInput input)
    {
        slot.CourseCode = input.CourseCode!;
        slot.DayOfWeek = input.DayOfWeek!.Value;
        slot.StartTime = input.StartTime!;
        slot.EndTime = input.EndTime!;
        slot.Room = string.IsNullOrWhiteSpace(input.Room) ? null : input.Room.Trim();
        slot.Kind = input.Kind!.Value;
        slot.StartDate = input.StartDate;
        slot.EndDate = input.EndDate;
    }
}
