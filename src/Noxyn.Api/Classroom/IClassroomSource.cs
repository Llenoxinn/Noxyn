using System.Text.Json.Serialization;

namespace Noxyn.Api.Classroom;

public enum ClassroomState
{
    Assigned,

    [JsonStringEnumMemberName("turned_in")]
    TurnedIn,

    Graded,
}

public record ClassroomStatus(bool Connected, string Mode);

public record ClassroomItem(string Id, string CourseCode, string Title, DateTime? DueAt, ClassroomState State, bool Sample = true);

public record ClassroomAnnouncement(string Id, string CourseCode, string Text, DateTime PostedAt, bool Sample = true);

/// <summary>Where Classroom data comes from. M2 uses sample data; a Google-backed source can replace it later.</summary>
public interface IClassroomSource
{
    ClassroomStatus Status { get; }

    IReadOnlyList<ClassroomItem> GetCoursework();

    IReadOnlyList<ClassroomAnnouncement> GetAnnouncements();
}
