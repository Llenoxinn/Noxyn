namespace Noxyn.Api.Domain;

/// <summary>One finished (or stopped) focus block. All DateTimes are UTC.</summary>
public class FocusSession
{
    public int Id { get; set; }
    public string? CourseCode { get; set; }
    public int? TaskId { get; set; }
    public DateTime StartedAt { get; set; }
    public DateTime EndedAt { get; set; }
    public int PlannedMinutes { get; set; }
    public bool Completed { get; set; }
}
