using System.Text.Json.Serialization;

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

    /// <summary>When the owner plans to start working on it (UTC); null when not planned.</summary>
    public DateTime? PlannedStartAt { get; set; }

    /// <summary>How long the work should take: 5 to 600 minutes in steps of 5.</summary>
    public int? EstimateMinutes { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }

    /// <summary>Shared by the occurrences of a weekly series (see POST /api/tasks/series); null for a one-off task.</summary>
    public Guid? SeriesId { get; set; }

    /// <summary>Set when the task is deleted. Deleted tasks are hidden, can be restored, and are purged after 30 days.</summary>
    [JsonIgnore]
    public DateTime? DeletedAt { get; set; }
}
