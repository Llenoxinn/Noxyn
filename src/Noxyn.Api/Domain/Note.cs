namespace Noxyn.Api.Domain;

/// <summary>A Markdown reviewer note. Tags are stored by EF as a JSON array.</summary>
public class Note
{
    public int Id { get; set; }
    public required string CourseCode { get; set; }
    public required string Title { get; set; }
    public string Body { get; set; } = "";
    public List<string> Tags { get; set; } = [];
    public DateTime CreatedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}
