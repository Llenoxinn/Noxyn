namespace Noxyn.Api.Domain;

/// <summary>One missed class meeting. Date is the Manila date.</summary>
public class Absence
{
    public int Id { get; set; }
    public required string CourseCode { get; set; }
    public DateOnly Date { get; set; }
    public double Hours { get; set; }
    public string? Note { get; set; }
}

/// <summary>A course's absence limit. A course without a row uses 20% of the class hours worked out from the schedule.</summary>
public class AbsenceLimit
{
    public const double DefaultPercent = 20;

    public required string CourseCode { get; set; }
    public double Percent { get; set; } = DefaultPercent;

    /// <summary>The semester's class hours, when the owner typed them. Null means work them out from the schedule.</summary>
    public double? ClassHours { get; set; }
}
