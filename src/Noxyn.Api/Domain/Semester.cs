namespace Noxyn.Api.Domain;

/// <summary>
/// The current semester's first and last day (Manila dates). One row, Id 1. Classes without their own dates show only
/// between these; with no semester set, classes repeat every week.
/// </summary>
public class Semester
{
    public const int SingletonId = 1;

    public int Id { get; set; } = SingletonId;
    public DateOnly? StartDate { get; set; }
    public DateOnly? EndDate { get; set; }

    /// <summary>What the owner calls it, at most 80 characters.</summary>
    public string? Name { get; set; }
}
