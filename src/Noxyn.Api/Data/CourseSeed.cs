using Noxyn.Api.Domain;

namespace Noxyn.Api.Data;

/// <summary>The 7 fixed courses, exactly as in the README table, then the DOJO practice area (P8).</summary>
public static class CourseSeed
{
    public static readonly Course[] All =
    [
        new() { Code = "ARTS 1", Title = "Critical Perspectives in the Arts", Type = CourseType.GE, Units = 3 },
        new() { Code = "MATH 10", Title = "Mathematics, Culture and Society", Type = CourseType.GE, Units = 3 },
        new() { Code = "CMSC 106", Title = "Research Methods for Computer Science", Type = CourseType.Major, Units = 3 },
        new() { Code = "CMSC 127", Title = "File Processing and Database Systems", Type = CourseType.Major, Units = 3 },
        new() { Code = "CMSC 133", Title = "Introduction to Computer Organization, Architecture, and Machine-level Programming", Type = CourseType.Major, Units = 3 },
        new() { Code = "CMSC 141", Title = "Introduction to the Theory of Computation", Type = CourseType.Major, Units = 3 },
        // The README leaves the PE 2 title blank and shows its units in parentheses (not credited).
        new() { Code = "PE 2", Title = "Physical Education 2", Type = CourseType.PE, Units = 2, Credited = false },
        // Not a semester course: holds promoted Dojo notes and is left out of semester counts (M7).
        new() { Code = "DOJO", Title = "Dojo", Type = CourseType.Practice, Units = 0, Credited = false },
    ];
}
