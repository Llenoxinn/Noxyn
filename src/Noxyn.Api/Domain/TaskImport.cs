namespace Noxyn.Api.Domain;

/// <summary>
/// Links one item of an imported file to the task made from it, unique by source and external id, so importing twice
/// never duplicates (P5). Title, Details and DueAt are what the last import wrote: a task field that differs from
/// them was edited by the owner, and an import leaves it alone.
/// </summary>
public class TaskImport
{
    public const string Ics = "ics";

    public int Id { get; set; }
    public required string Source { get; set; }
    public required string ExternalId { get; set; }

    /// <summary>Null once the owner's deleted task has been purged. The row stays, so the item is not imported again.</summary>
    public int? TaskId { get; set; }

    public required string Title { get; set; }
    public string? Details { get; set; }
    public DateTime DueAt { get; set; }
}
