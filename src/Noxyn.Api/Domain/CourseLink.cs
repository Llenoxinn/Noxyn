namespace Noxyn.Api.Domain;

public enum LinkKind
{
    Syllabus,
    Handout,
    Classroom,
    Reference,
    Other,
}

/// <summary>A web link kept for a course: its syllabus, a handout, the Classroom page. Links only, never files (G3).</summary>
public class CourseLink
{
    public int Id { get; set; }
    public required string CourseCode { get; set; }
    public LinkKind Kind { get; set; }
    public required string Title { get; set; }
    public required string Url { get; set; }
}
