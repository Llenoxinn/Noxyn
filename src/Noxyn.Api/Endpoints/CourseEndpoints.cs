using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;

namespace Noxyn.Api.Endpoints;

public static class CourseEndpoints
{
    public static void MapCourseEndpoints(this IEndpointRouteBuilder app)
    {
        // The key is the text code, so the database may scan in code order; restore the README order explicitly.
        app.MapGet("/api/courses", async (NoxynDbContext db) =>
        {
            var courses = await db.Courses.AsNoTracking().ToListAsync();
            return courses.OrderBy(c => Array.FindIndex(CourseSeed.All, s => s.Code == c.Code));
        });
    }
}
