using Noxyn.Api.Classroom;

namespace Noxyn.Api.Endpoints;

public static class ClassroomEndpoints
{
    public static void MapClassroomEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/classroom");
        group.MapGet("/status", (IClassroomSource source) => source.Status);
        group.MapGet("/coursework", (IClassroomSource source) => source.GetCoursework());
        group.MapGet("/announcements", (IClassroomSource source) => source.GetAnnouncements());
    }
}
