using System.Text.Json;

namespace Noxyn.Api.Endpoints;

public static class JsonFieldErrors
{
    /// <summary>
    /// Turns a request body that cannot be read (an unknown enum value, a wrong type, broken JSON) into the same
    /// 400 ValidationProblemDetails the validators return, keyed by the field that failed.
    /// Needs RouteHandlerOptions.ThrowOnBadRequest, which is on by default only in Development.
    /// </summary>
    public static void UseJsonFieldErrors(this IApplicationBuilder app)
    {
        app.Use(async (context, next) =>
        {
            try
            {
                await next(context);
            }
            catch (BadHttpRequestException ex) when (!context.Response.HasStarted)
            {
                var result = ex.InnerException is JsonException json
                    ? Results.ValidationProblem(new Dictionary<string, string[]> { [FieldName(json.Path)] = ["This value is not valid."] })
                    : Results.Problem(ex.Message, statusCode: ex.StatusCode);
                await result.ExecuteAsync(context);
            }
        });
    }

    /// <summary>"$.type" becomes "type". A body that is broken as a whole is reported as "body".</summary>
    private static string FieldName(string? path) => path is { Length: > 2 } && path.StartsWith("$.", StringComparison.Ordinal) ? path[2..] : "body";
}
