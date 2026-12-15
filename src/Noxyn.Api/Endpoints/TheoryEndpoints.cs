using Noxyn.Theory;

namespace Noxyn.Api.Endpoints;

public record CompileInput(string? Regex);

public record CompileResult(IEnumerable<char> Alphabet);

/// <summary>HTTP edge of the F# theory library: checks limits and maps F# values to plain records.</summary>
public static class TheoryEndpoints
{
    public static void MapTheoryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/theory");

        group.MapPost("/regex/compile", (CompileInput input) =>
        {
            var v = new Validator();
            if (string.IsNullOrWhiteSpace(input.Regex))
            {
                v.Add("regex", "Enter a regex. Use ε for the empty string.");
                return v.ToResult();
            }

            return Results.Ok(new CompileResult(Regex.alphabet(input.Regex)));
        });
    }
}
