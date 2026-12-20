namespace Noxyn.Api.Domain;

public enum SlotKind
{
    Lecture,
    Lab,
    Other,
}

/// <summary>A weekly class block. Times are local "HH:mm" strings, not instants.</summary>
public class ScheduleSlot
{
    public int Id { get; set; }
    public required string CourseCode { get; set; }

    /// <summary>0 = Sunday ... 6 = Saturday.</summary>
    public int DayOfWeek { get; set; }

    public required string StartTime { get; set; }
    public required string EndTime { get; set; }
    public string? Room { get; set; }
    public SlotKind Kind { get; set; }

    /// <summary>First and last Manila date this class meets. Null means the semester's date (or no limit).</summary>
    public DateOnly? StartDate { get; set; }

    public DateOnly? EndDate { get; set; }
}
