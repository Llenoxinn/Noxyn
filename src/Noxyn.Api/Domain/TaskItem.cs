namespace Noxyn.Api.Domain;

public enum TaskType
{
    Assignment,
    Exam,
    Quiz,
    Reading,
    Project,
    Other,
}

public enum Priority
{
    Low,
    Normal,
    High,
}

/// <summary>A to-do item. All DateTimes are UTC.</summary>
public class TaskItem
{
    public int Id { get; set; }
    public required string Title { get; set; }
    public string? Details { get; set; }
    public string? CourseCode { get; set; }
    public TaskType Type { get; set; }
    public Priority Priority { get; set; }
    public DateTime? DueAt { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
