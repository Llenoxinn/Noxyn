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

public record AnalyzeInput(string? Attributes, string? Dependencies);

/// <summary>Attribute lists are in the order the attributes were entered.</summary>
public record DependencyDto(IEnumerable<string> Left, IEnumerable<string> Right);

public record ClosureStepDto(DependencyDto Dependency, IEnumerable<string> Added);

public record ClosureDto(IEnumerable<string> Of, IEnumerable<string> Closure, IEnumerable<ClosureStepDto> Steps);

public record SynthesisDto(IEnumerable<IEnumerable<string>> Relations, bool KeyAdded);

public record SplitDto(IEnumerable<string> Relation, DependencyDto Violation, IEnumerable<string> First, IEnumerable<string> Second);

public record BcnfDto(IEnumerable<IEnumerable<string>> Relations, IEnumerable<SplitDto> Steps, IEnumerable<DependencyDto> Lost);

/// <summary>Violation breaks the next normal form up, or is null at BCNF.</summary>
public record AnalyzeResult(
    IEnumerable<ClosureDto> Closures,
    IEnumerable<IEnumerable<string>> Keys,
    IEnumerable<string> Prime,
    string NormalForm,
    DependencyDto? Violation,
    SynthesisDto Synthesis,
    BcnfDto Bcnf);

/// <summary>From is "decimal" (the default) or "hex".</summary>
public record FloatInput(string? Value, string? From);

/// <summary>Kind is zero, subnormal, normal, infinity or nan. Exponent is the stored (biased) field.</summary>
public record FloatDto(
    string Format,
    string Hex,
    int Sign,
    string ExponentBits,
    string FractionBits,
    int Exponent,
    int Bias,
    int Unbiased,
    string Kind,
    string Exact);

public record GrammarInput(string? Grammar, string? Input);

/// <summary>An empty Right is ε.</summary>
public record RuleDto(string Left, IEnumerable<string> Right);

public record GrammarStepDto(string Name, string Start, IEnumerable<RuleDto> Rules);

/// <summary>A tree with no children is a terminal (or ε).</summary>
public record TreeDto(string Symbol, IEnumerable<TreeDto> Children);

/// <summary>Table[length - 1][i] holds the nonterminals deriving the substring of that length at i.</summary>
public record GrammarResult(IEnumerable<GrammarStepDto> Steps, IEnumerable<IEnumerable<IEnumerable<string>>> Table, bool Accepted, TreeDto? Tree);

/// <summary>Kind is "regex" or "keys". A missing seed picks a random one.</summary>
public record PracticeInput(string? Kind, int? Seed);

/// <summary>A regex exercise fills Alphabet and States (a minimal DFA); a keys exercise fills Attributes and Dependencies.</summary>
public record PracticeExercise(
    string Kind,
    int Seed,
    IEnumerable<char>? Alphabet,
    IEnumerable<DfaStateDto>? States,
    IEnumerable<string>? Attributes,
    IEnumerable<DependencyDto>? Dependencies);

public record PracticeAnswer(string? Kind, int? Seed, string? Answer);

/// <summary>Reason is "not a superkey" or "not minimal".</summary>
public record WrongKeyDto(IEnumerable<string> Key, string Reason);

/// <summary>Regex answers fill Counterexample and AcceptedBy ("yours" or "expected"); key answers fill Wrong and Missing.</summary>
public record PracticeResult(bool Correct, string? Counterexample, string? AcceptedBy, IEnumerable<WrongKeyDto>? Wrong, int? Missing);

public record TuringInput(string? Rules, string? Accept, string? Reject, string? Input);

/// <summary>Head is an index into Tape. Blank cells are _.</summary>
public record ConfigDto(string State, string Tape, int Head);

/// <summary>
/// Status is accepted, rejected or step-limit. Trace holds the first configurations; Truncated says the run was longer.
/// Reason says why a rejected run stopped.
/// </summary>
public record TuringResult(string Status, string Reason, int Steps, bool Truncated, IEnumerable<ConfigDto> Trace, ConfigDto Final);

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

        group.MapPost("/float/inspect", (FloatInput input) =>
        {
            if (input.From is not (null or "decimal" or "hex"))
            {
                var v = new Validator();
                v.Add("from", "Use decimal or hex.");
                return v.ToResult();
            }

            var text = input.Value ?? "";
            if (input.From == "hex")
            {
                var read = Float.fromHex(text);
                return read.IsOk ? Results.Ok(new[] { ToDto(read.ResultValue) }) : FloatError(read.ErrorValue);
            }

            var parsed = Float.fromDecimal(text);
            return parsed.IsOk
                ? Results.Ok(new[] { ToDto(parsed.ResultValue.Item1), ToDto(parsed.ResultValue.Item2) })
                : FloatError(parsed.ErrorValue);
        });

        group.MapPost("/grammar/parse", (GrammarInput input) =>
        {
            var v = new Validator();
            var text = input.Input ?? "";
            if (text.Length > Grammar.MaxInput)
            {
                v.Add("input", $"Use {Grammar.MaxInput} characters or fewer.");
            }

            var parsed = Grammar.parse(input.Grammar ?? "");
            if (parsed.IsError)
            {
                v.Add("grammar", parsed.ErrorValue);
            }

            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var converted = Grammar.toCnf(parsed.ResultValue);
            if (converted.IsError)
            {
                v.Add("grammar", converted.ErrorValue);
                return v.ToResult();
            }

            var steps = converted.ResultValue;
            var result = Grammar.cyk(steps.Last().Grammar, text);
            return Results.Ok(new GrammarResult(
                steps.Select(s => new GrammarStepDto(s.Name, s.Grammar.Start, s.Grammar.Rules.Select(r => new RuleDto(r.Item1, r.Item2)))),
                result.Table,
                result.Tree is not null,
                result.Tree?.Value is { } tree ? ToDto(tree) : null));
        });

        group.MapPost("/practice/new", (PracticeInput input) =>
        {
            if (PracticeKindError(input.Kind) is { } invalid)
            {
                return invalid;
            }

            var seed = input.Seed ?? Random.Shared.Next(1, 1_000_000);
            if (input.Kind == "regex")
            {
                var exercise = Practice.regexExercise(seed);
                return Results.Ok(new PracticeExercise("regex", seed, exercise.Dfa.Alphabet, ToDto(exercise.Dfa), null, null));
            }

            var schema = Practice.keysExercise(seed).Schema;
            var order = schema.Attributes.ToList();
            string[] Names(FSharpSet<string> set) => set.OrderBy(order.IndexOf).ToArray();
            return Results.Ok(new PracticeExercise("keys", seed, null, null, order,
                schema.Dependencies.Select(d => new DependencyDto(Names(d.Left), Names(d.Right)))));
        });

        group.MapPost("/practice/check", (PracticeAnswer input) =>
        {
            if (PracticeKindError(input.Kind) is { } invalid)
            {
                return invalid;
            }

            var v = new Validator();
            if (input.Seed is not { } seed)
            {
                v.Add("seed", "Seed is required.");
                return v.ToResult();
            }

            if ((input.Answer ?? "").Length > MaxRegexLength)
            {
                v.Add("answer", $"Use {MaxRegexLength} characters or fewer.");
                return v.ToResult();
            }

            if (input.Kind == "regex")
            {
                if (string.IsNullOrWhiteSpace(input.Answer))
                {
                    v.Add("answer", "Enter a regex. Use ε for the empty string.");
                    return v.ToResult();
                }

                var checkedRegex = Practice.checkRegex(seed, input.Answer);
                if (checkedRegex.IsError)
                {
                    v.Add("answer", checkedRegex.ErrorValue);
                    return v.ToResult();
                }

                var r = checkedRegex.ResultValue;
                var word = r.Counterexample?.Value;
                return Results.Ok(new PracticeResult(r.Correct, word, word is null ? null : r.AcceptedByYours ? "yours" : "expected", null, null));
            }

            var checkedKeys = Practice.checkKeys(seed, input.Answer ?? "");
            if (checkedKeys.IsError)
            {
                v.Add("answer", checkedKeys.ErrorValue);
                return v.ToResult();
            }

            var order = Practice.keysExercise(seed).Schema.Attributes.ToList();
            var k = checkedKeys.ResultValue;
            return Results.Ok(new PracticeResult(k.Correct, null, null,
                k.Wrong.Select(w => new WrongKeyDto(w.Item1.OrderBy(order.IndexOf), w.Item2)), k.Missing));
        });

        group.MapPost("/turing/run", (TuringInput input) =>
        {
            var v = new Validator();
            var parsed = Turing.parse(input.Rules ?? "", input.Accept ?? "", input.Reject ?? "");
            if (parsed.IsError)
            {
                var message = parsed.ErrorValue;
                v.Add(message.Contains("accept state") ? "accept" : message.Contains("reject state") || message.Contains("must differ") ? "reject" : "rules", message);
                return v.ToResult();
            }

            var run = Turing.run(parsed.ResultValue, input.Input ?? "");
            if (run.IsError)
            {
                v.Add("input", run.ErrorValue);
                return v.ToResult();
            }

            var result = run.ResultValue;
            var status = result.Status.Tag switch
            {
                Turing.Status.Tags.Accepted => "accepted",
                Turing.Status.Tags.Rejected => "rejected",
                _ => "step-limit",
            };
            return Results.Ok(new TuringResult(
                status,
                result.Reason,
                result.Steps,
                result.Steps + 1 > result.Trace.Length,
                result.Trace.Select(ToDto),
                ToDto(result.Final)));
        });

        group.MapPost("/fd/analyze", (AnalyzeInput input) =>
        {
            var parsed = Normalization.parse(input.Attributes ?? "", input.Dependencies ?? "");
            if (parsed.IsError)
            {
                var v = new Validator();
                v.Add(parsed.ErrorValue.Field, parsed.ErrorValue.Message);
                return v.ToResult();
            }

            var schema = parsed.ResultValue;
            var order = schema.Attributes.ToList();

            // F# sets sort by name; show attributes in the order the owner typed them instead.
            string[] Names(FSharpSet<string> set) => set.OrderBy(order.IndexOf).ToArray();
            DependencyDto Dep(Normalization.Dependency d) => new(Names(d.Left), Names(d.Right));

            var closures = order.Select(a =>
            {
                var start = SetModule.Singleton(a);
                var steps = Normalization.closureSteps(schema.Dependencies, start);
                return new ClosureDto([a], Names(Normalization.closure(schema.Dependencies, start)),
                    steps.Select(s => new ClosureStepDto(Dep(s.Item1), Names(s.Item2))));
            });

            var keys = Normalization.candidateKeys(schema)
                .Select(Names)
                .OrderBy(k => k.Length)
                .ThenBy(k => string.Join(",", k.Select(a => order.IndexOf(a).ToString("D2"))))
                .ToList();
            var prime = order.Where(a => keys.Any(k => k.Contains(a))).ToArray();

            var (form, violation) = Normalization.normalForm(schema);
            var (synthesized, keyAdded) = Normalization.synthesize(schema);
            var (relations, splits) = Normalization.decompose(schema);
            var lost = Normalization.lost(relations, schema.Dependencies);

            return Results.Ok(new AnalyzeResult(
                closures,
                keys,
                prime,
                FormName(form),
                violation?.Value is { } broken ? Dep(broken) : null,
                new SynthesisDto(synthesized.Select(Names), keyAdded),
                new BcnfDto(
                    relations.Select(Names),
                    splits.Select(s => new SplitDto(Names(s.Relation), Dep(s.Violation), Names(s.Parts.Item1), Names(s.Parts.Item2))),
                    lost.Select(Dep))));
        });
    }

    private static IResult? PracticeKindError(string? kind)
    {
        if (kind is "regex" or "keys")
        {
            return null;
        }

        var v = new Validator();
        v.Add("kind", "Use regex or keys.");
        return v.ToResult();
    }

    private static ConfigDto ToDto(Turing.Config c) => new(c.State, c.Tape, c.Head);

    private static TreeDto ToDto(Grammar.Tree tree) => new(tree.Symbol, tree.Children.Select(ToDto));

    private static IResult FloatError(string message)
    {
        var v = new Validator();
        v.Add("value", message);
        return v.ToResult();
    }

    private static FloatDto ToDto(Float.Inspection f) => new(
        f.Format.IsSingle ? "single" : "double",
        Float.hex(f),
        f.Sign,
        Float.exponentBits(f),
        Float.fractionBits(f),
        f.Exponent,
        Float.bias(f.Format),
        Float.unbiased(f),
        f.Kind.ToString().ToLowerInvariant(),
        Float.exact(f));

    private static string FormName(Normalization.NormalForm form) => form.Tag switch
    {
        Normalization.NormalForm.Tags.First => "1NF",
        Normalization.NormalForm.Tags.Second => "2NF",
        Normalization.NormalForm.Tags.Third => "3NF",
        _ => "BCNF",
    };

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
