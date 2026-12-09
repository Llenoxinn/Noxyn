namespace Noxyn.Api.Classroom;

/// <summary>Made-up Classroom data, dated relative to today so it always looks current. Never saved.</summary>
public class SampleClassroomSource(TimeProvider clock) : IClassroomSource
{
    // 23:59 Manila (UTC+8) is 15:59 UTC.
    private static readonly TimeSpan ManilaDeadline = new(15, 59, 0);

    public ClassroomStatus Status { get; } = new(Connected: false, Mode: "sample");

    private DateTime Today => clock.GetUtcNow().UtcDateTime.Date;

    private DateTime Due(int daysFromToday) => Today.AddDays(daysFromToday).Add(ManilaDeadline);

    public IReadOnlyList<ClassroomItem> GetCoursework() =>
    [
        new("sample-cw-1", "CMSC 141", "Problem Set 3: DFA and NFA construction", Due(2), ClassroomState.Assigned),
        new("sample-cw-2", "CMSC 127", "Laboratory 4: ER diagram to relational schema", Due(4), ClassroomState.Assigned),
        new("sample-cw-3", "CMSC 133", "Exercise: Two's complement and bitwise operations", Due(-1), ClassroomState.TurnedIn),
        new("sample-cw-4", "MATH 10", "Reflection paper: Mathematics in nature", Due(6), ClassroomState.Assigned),
        new("sample-cw-5", "ARTS 1", "Art critique: a local mural", Due(9), ClassroomState.Assigned),
        new("sample-cw-6", "CMSC 106", "Research topic proposal (1 page)", Due(-5), ClassroomState.Graded),
        new("sample-cw-7", "PE 2", "Fitness log, week 5", Due(1), ClassroomState.Assigned),
        new("sample-cw-8", "CMSC 127", "Quiz 2: Normalization", null, ClassroomState.TurnedIn),
    ];

    public IReadOnlyList<ClassroomAnnouncement> GetAnnouncements() =>
    [
        new("sample-an-1", "CMSC 141", "Problem Set 3 is posted. Bring your questions to Thursday's consultation.", Today.AddDays(-1).AddHours(2)),
        new("sample-an-2", "CMSC 127", "Lab 4 will use the sample university database. Download the script before class.", Today.AddHours(1)),
        new("sample-an-3", "MATH 10", "Class is moved to the AVR on Friday.", Today.AddDays(-2).AddHours(5)),
        new("sample-an-4", "CMSC 133", "Midterm coverage: number systems through assembly basics.", Today.AddDays(-3).AddHours(3)),
        new("sample-an-5", "PE 2", "Wear proper activewear for the fitness test next meeting.", Today.AddDays(-4).AddHours(1)),
    ];
}
