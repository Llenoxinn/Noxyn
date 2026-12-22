using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

/// <summary>The only parts of a course the owner can change. Null (or left out) goes back to the default.</summary>
public sealed record CourseLook(string? Mark, string? Color);

public static partial class CourseEndpoints
{
    /// <summary>
    /// The course marks and the course editor's extra choices: keys of MARKS in web/src/design/marks.ts.
    /// Its Dojo and logo marks are not offered to courses. Keep the two lists together.
    /// </summary>
    public static readonly IReadOnlySet<string> Marks = new HashSet<string>(StringComparer.Ordinal)
    {
        "arts1", "math10", "cmsc106", "cmsc127", "cmsc133", "cmsc141", "pe2",
        "book", "flask", "globe", "bars", "tune", "talk", "leaf", "atom", "coin", "pen", "hall", "heart", "star", "cup",
    };

    [GeneratedRegex(@"^#[0-9a-fA-F]{6}\z")]
    private static partial Regex HexColor();

    /// <summary>Adds an error for an unknown mark or a colour not written "#rrggbb".</summary>
    public static void ValidateLook(Validator v, string markField, string colorField, string? mark, string? color)
    {
        if (mark is not null && !Marks.Contains(mark))
        {
            v.Add(markField, $"Unknown mark '{mark}'.");
        }

        if (color is not null && !HexColor().IsMatch(color))
        {
            v.Add(colorField, $"Colour '{color}' must be written #rrggbb.");
        }
    }

    public static void Apply(Course course, string? mark, string? color)
    {
        course.Mark = mark;
        course.Color = color?.ToLowerInvariant();
    }

    public static void MapCourseEndpoints(this IEndpointRouteBuilder app)
    {
        // The key is the text code, so the database may scan in code order; restore the README order explicitly.
        app.MapGet("/api/courses", async (NoxynDbContext db) =>
        {
            var courses = await db.Courses.AsNoTracking().ToListAsync();
            return courses.OrderBy(c => Array.FindIndex(CourseSeed.All, s => s.Code == c.Code));
        });

        app.MapPatch("/api/courses/{code}", async (string code, CourseLook input, NoxynDbContext db) =>
        {
            var course = await db.Courses.FindAsync(code);
            if (course is null)
            {
                return Results.NotFound();
            }

            var v = new Validator();
            if (course.Type == CourseType.Practice)
            {
                v.Add("code", "The Dojo practice area cannot be edited.");
            }

            ValidateLook(v, "mark", "color", input.Mark, input.Color);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            Apply(course, input.Mark, input.Color);
            await db.SaveChangesAsync();
            return Results.Ok(course);
        });
    }
}
