using Microsoft.FSharp.Collections;
using Noxyn.Theory;

namespace Noxyn.Api.Endpoints;

public record CompileInput(string? Regex);

/// <summary>A null symbol is an ε edge.</summary>
public record NfaEdgeDto(int From, char? Symbol, int To);

public record NfaDto(int Start, int Accept, IEnumerable<NfaEdgeDto> Edges);

/// <summary>State 0 is the start. Next has one target per alphabet symbol, in alphabet order.</summary>
public record DfaStateDto(IEnumerable<int> Members, bool Accepting, bool Dead, int[] Next);

public record CompileResult(
    IEnumerable<char> Alphabet,
    string Parsed,
    NfaDto Nfa,
    IEnumerable<DfaStateDto> Dfa,
    IEnumerable<int[]> Rounds,
    IEnumerable<DfaStateDto> Minimal);

public record CompareInput(string? First, string? Second);

/// <summary>Word leads the two minimal DFAs to the states First and Second.</summary>
public record VisitDto(string Word, int First, int Second, bool FirstAccepts, bool SecondAccepts);

/// <summary>When not equivalent, only AcceptedBy ("first" or "second") accepts the counterexample.</summary>
public record CompareResult(bool Equivalent, string? Counterexample, string? AcceptedBy, IEnumerable<VisitDto> Visits, int VisitCount);

/// <summary>HTTP edge of the F# theory library: checks limits and maps F# values to plain records.</summary>
public static class TheoryEndpoints
{
    private const int MaxRegexLength = 200;
    private const int MaxDfaStates = 512;
    private const int ShownVisits = 50;

    public static void MapTheoryEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/theory");

        group.MapPost("/regex/compile", (CompileInput input) =>
        {
            var v = new Validator();
            if (ParseRegex(v, "regex", input.Regex) is not { } regex)
            {
                return v.ToResult();
            }

            var alphabet = Regex.alphabet(input.Regex);
            var nfa = Automata.toNfa(regex);
            if (Automata.toDfa(MaxDfaStates, alphabet, nfa)?.Value is not { } dfa)
            {
                v.Add("regex", TooManyStates);
                return v.ToResult();
            }

            var (minimal, rounds) = Automata.minimize(dfa);
            return Results.Ok(new CompileResult(
                alphabet,
                Regex.show(regex),
                new NfaDto(nfa.Start, nfa.Accept, nfa.Edges.Select(e => new NfaEdgeDto(e.Item1, e.Item2?.Value, e.Item3))),
                ToDto(dfa),
                rounds,
                ToDto(minimal)));
        });

        group.MapPost("/regex/compare", (CompareInput input) =>
        {
            var v = new Validator();
            var alphabet = Regex.alphabet(input.First + input.Second);
            var first = MinimalDfa(v, "first", input.First, alphabet);
            var second = MinimalDfa(v, "second", input.Second, alphabet);
            if (first is null || second is null)
            {
                return v.ToResult();
            }

            var result = Equivalence.compare(ShownVisits, first, second);
            var visits = result.Visits.Select(p => new VisitDto(
                p.Word, p.Left, p.Right, first.States[p.Left].Accepting, second.States[p.Right].Accepting));

            var counterexample = result.Counterexample?.Value;
            var acceptedBy = counterexample is null ? null : Automata.accepts(first, counterexample) ? "first" : "second";
            return Results.Ok(new CompareResult(counterexample is null, counterexample, acceptedBy, visits, result.VisitCount));
        });
    }

    private static string TooManyStates => $"This regex needs more than {MaxDfaStates} DFA states.";

    /// <summary>Returns null after adding a field error when the text is missing, too long or not a regex.</summary>
    private static Regex.Regex? ParseRegex(Validator v, string field, string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            v.Add(field, "Enter a regex. Use ε for the empty string.");
            return null;
        }

        if (text.Length > MaxRegexLength)
        {
            v.Add(field, $"Use {MaxRegexLength} characters or fewer.");
            return null;
        }

        var result = Regex.parse(text);
        if (result.IsError)
        {
            v.Add(field, $"Position {result.ErrorValue.Position}: {result.ErrorValue.Message}");
            return null;
        }

        return result.ResultValue;
    }

    private static Automata.Dfa? MinimalDfa(Validator v, string field, string? text, FSharpList<char> alphabet)
    {
        if (ParseRegex(v, field, text) is not { } regex)
        {
            return null;
        }

        if (Automata.toDfa(MaxDfaStates, alphabet, Automata.toNfa(regex))?.Value is not { } dfa)
        {
            v.Add(field, TooManyStates);
            return null;
        }

        return Automata.minimize(dfa).Item1;
    }

    private static IEnumerable<DfaStateDto> ToDto(Automata.Dfa dfa)
        => dfa.States.Select((s, i) => new DfaStateDto(s.Members, s.Accepting, Automata.isDead(dfa, i), s.Next));
}
