namespace Noxyn.Api.Domain;

/// <summary>A question parsed from a note (a Q:/A: pair or a ```review block), with its Leitner progress.</summary>
public class ReviewCard
{
    /// <summary>sha1 of the note id and the normalized question, so editing the answer keeps the progress.</summary>
    public required string CardKey { get; set; }

    public int NoteId { get; set; }
    public required string Question { get; set; }
    public required string Answer { get; set; }

    /// <summary>Leitner box 1 to 5.</summary>
    public int Box { get; set; } = 1;

    public DateTime DueAt { get; set; }

    /// <summary>"card", "code" or "trace".</summary>
    public string Kind { get; set; } = "card";

    /// <summary>For code and trace: the question as JSON (the code, its tests, its solution). Null for a card.</summary>
    public string? Payload { get; set; }
}
