namespace Noxyn.Api.Domain;

/// <summary>A note the owner chose to study for an exam task. Goes away with either of them.</summary>
public class ExamNote
{
    public int TaskId { get; set; }
    public int NoteId { get; set; }
}
