using Microsoft.Net.Http.Headers;

namespace Noxyn.Api.Endpoints;

/// <summary>
/// The API has no login, so a web page open in the same browser could call it. This refuses /api requests that a
/// browser says came from another origin, and requests addressed to any name but this computer (a domain made to
/// point at 127.0.0.1 would otherwise count as the same origin). Programs on this computer send neither header.
/// </summary>
public static class LocalGuard
{
    public static void UseLocalGuard(this IApplicationBuilder app)
    {
        app.Use(async (context, next) =>
        {
            if (context.Request.Path.StartsWithSegments("/api") && !IsLocal(context.Request))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            await next(context);
        });
    }

    private static bool IsLocal(HttpRequest request)
    {
        if (request.Host.Host is not ("localhost" or "127.0.0.1" or "[::1]"))
        {
            return false;
        }

        // Every current browser sends this and a page cannot set it. "none" is an address typed by the owner.
        if (request.Headers["Sec-Fetch-Site"].ToString() is { Length: > 0 } site)
        {
            return site is "same-origin" or "none";
        }

        var origin = request.Headers[HeaderNames.Origin].ToString();
        return origin.Length == 0 || string.Equals(origin, $"{request.Scheme}://{request.Host}", StringComparison.OrdinalIgnoreCase);
    }
}
