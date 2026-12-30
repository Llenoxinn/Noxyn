using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Endpoints;

public sealed record CourseLinkInput(string? CourseCode, LinkKind? Kind, string? Title, string? Url);

public static class CourseLinkEndpoints
{
    public static void MapCourseLinkEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/links");

        group.MapGet("/", async (NoxynDbContext db, string? courseCode) =>
        {
            var links = await db.CourseLinks.AsNoTracking().Where(l => string.IsNullOrEmpty(courseCode) || l.CourseCode == courseCode).ToListAsync();
            return links.OrderBy(l => l.Kind).ThenBy(l => l.Title, StringComparer.OrdinalIgnoreCase).ThenBy(l => l.Id);
        });

        group.MapPost("/", async (CourseLinkInput input, NoxynDbContext db) =>
        {
            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var link = new CourseLink { CourseCode = input.CourseCode!, Kind = input.Kind!.Value, Title = input.Title!.Trim(), Url = input.Url!.Trim() };
            db.CourseLinks.Add(link);
            await db.SaveChangesAsync();
            return Results.Created($"/api/links/{link.Id}", link);
        });

        group.MapPut("/{id:int}", async (int id, CourseLinkInput input, NoxynDbContext db) =>
        {
            var link = await db.CourseLinks.FindAsync(id);
            if (link is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            (link.CourseCode, link.Kind, link.Title, link.Url) = (input.CourseCode!, input.Kind!.Value, input.Title!.Trim(), input.Url!.Trim());
            await db.SaveChangesAsync();
            return Results.Ok(link);
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db) =>
            await db.CourseLinks.Where(l => l.Id == id).ExecuteDeleteAsync() == 0 ? Results.NotFound() : Results.NoContent());
    }

    /// <summary>Only http and https, so a saved link can never run a script ("javascript:") when it is clicked.</summary>
    public static bool IsWebAddress(string? url)
        => url is { Length: <= 2_000 } && Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri) && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);

    private static async Task<Validator> ValidateAsync(NoxynDbContext db, CourseLinkInput input)
    {
        var v = new Validator();
        v.Title(input.Title);
        await v.CourseCodeAsync(db, input.CourseCode, required: true);
        if (input.Kind is null)
        {
            v.Add("kind", "Kind is required.");
        }

        if (!IsWebAddress(input.Url))
        {
            v.Add("url", "Enter a full web address that starts with http:// or https://.");
        }

        return v;
    }
}
