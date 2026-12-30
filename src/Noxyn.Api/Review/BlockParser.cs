using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Noxyn.Api.Review;

/// <summary>
/// One code or trace question from the lines inside a ```review fence (format: docs/specs/code-questions.md).
/// Gives the card, or says where and why the block is broken. Nothing here runs the code.
/// </summary>
public static partial class BlockParser
{
    public const string Code = "code";
    public const string Trace = "trace";

    [GeneratedRegex(@"^--- (start|tables|tests|solution|code|answer|why)\s*$")]
    private static partial Regex Marker();

    [GeneratedRegex(@"^\s*([A-Za-z_$][\w$]*)\(")]
    private static partial Regex Call();

    [GeneratedRegex(@"^\s*(e(?:ax|bx|cx|dx|si|di))\s*=\s*(-?\d{1,9})\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex Register();

    [GeneratedRegex(@"\border\s+by\b", RegexOptions.IgnoreCase)]
    private static partial Regex OrderBy();

    private static readonly JsonSerializerOptions Options = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
    };

    private sealed record Payload
    {
        public required string Lang { get; init; }
        public required string Src { get; init; }
        public string? Fix { get; init; }
        public string? Fn { get; init; }
        public string? Out { get; init; }
        public string? Answer { get; init; }
        public string? Setup { get; init; }
        public bool? Ordered { get; init; }
        public List<object>? Tests { get; init; }
    }

    private sealed record JsTest(string Show, JsonElement In, JsonElement Want);

    private sealed record AsmTest(string Show, Dictionary<string, int> Regs, int Want);

    private sealed record SqlTest(string Show, JsonElement Want);

    /// <summary>
    /// What a block holds. Card is null when it is broken, and Problem says why, at Offset lines into the block (-1 is
    /// the fence line). Title and Kind are what could still be read of a block, broken or not.
    /// </summary>
    public sealed record Block(ParsedCard? Card, int Offset, string? Problem, string? Title, string? Kind);

    private sealed record Section(int Marker, List<string> Lines)
    {
        /// <summary>Where the first line with something on it is.</summary>
        public int First => Marker + 1 + Math.Max(0, Lines.FindIndex(l => !string.IsNullOrWhiteSpace(l)));
    }

    private sealed record Fault(int Offset, string Problem);

    /// <param name="info">What follows "review" on the fence line, such as "code js".</param>
    public static Block Parse(string info, IReadOnlyList<string> lines)
    {
        var words = info.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var said = words.Length > 0 && words[0] is Code or Trace ? words[0] : null;

        var sections = new Dictionary<string, Section>();
        var head = new List<string>();
        var into = head;
        Fault? twice = null;
        for (var i = 0; i < lines.Count; i++)
        {
            var marker = Marker().Match(lines[i]);
            if (!marker.Success)
            {
                into.Add(lines[i]);
                continue;
            }

            var name = marker.Groups[1].Value;
            into = [];
            if (!sections.TryAdd(name, new Section(i, into)))
            {
                twice ??= new Fault(i, $"The section --- {name} is written twice.");
            }
        }

        var written = string.Join('\n', head).Trim().Split('\n', 2);
        var first = written[0].Trim();
        // A line starting "---" is a section marker gone wrong, not a title.
        var title = first.Length == 0 || first.StartsWith("---", StringComparison.Ordinal) ? null : first;
        Block Broken(int offset, string problem) => new(null, offset, problem, title, said);

        if (words is not [var kind, var lang] || kind is not (Code or Trace) || lang is not ("js" or "asm" or "sql") || (kind == Trace && lang == "js"))
        {
            return Broken(-1, "The first line must be review code js, asm or sql, or review trace asm or sql.");
        }

        if (title is null)
        {
            return Broken(-1, "The block has no title.");
        }

        if (twice is not null)
        {
            return Broken(twice.Offset, twice.Problem);
        }

        string[] required = kind == Trace ? ["code", "answer", "why"] : lang == "sql" ? ["start", "tables", "tests", "solution"] : ["start", "tests", "solution"];
        string[] optional = kind == Trace && lang == "sql" ? ["tables"] : [];
        foreach (var (name, section) in sections)
        {
            if (!required.Contains(name) && !optional.Contains(name))
            {
                return Broken(section.Marker, $"This block has no use for a section --- {name}.");
            }
        }

        if (required.FirstOrDefault(name => !sections.ContainsKey(name)) is { } missing)
        {
            return Broken(-1, $"This block needs a section --- {missing}.");
        }

        // Code keeps its indentation; a start may end on an indented empty line, where the caret goes.
        var text = sections.ToDictionary(s => s.Key, s => string.Join('\n', s.Value.Lines.SkipWhile(string.IsNullOrWhiteSpace).Reverse().SkipWhile(l => l.Length == 0).Reverse()));
        foreach (var (name, section) in sections)
        {
            if (name != "start" && string.IsNullOrWhiteSpace(text[name]))
            {
                return Broken(section.Marker, $"The section --- {name} is empty.");
            }
        }

        var prompt = written.Length > 1 ? written[1].Trim() : "";
        ParsedCard? card;
        Fault? fault;
        if (kind == Trace)
        {
            card = TraceCard(lang, title, prompt, text);
            fault = card is null
                ? new Fault(sections["answer"].First, lang == "asm" ? "The answer must look like eax = 10." : "The answer must be the number of rows.")
                : null;
        }
        else
        {
            (card, fault) = CodeCard(lang, title, prompt, text, sections["tests"]);
        }

        return fault is null ? new Block(card, 0, null, title, said) : Broken(fault.Offset, fault.Problem);
    }

    private static ParsedCard? TraceCard(string lang, string title, string prompt, Dictionary<string, string> text)
    {
        var answer = text["answer"].Trim();
        string? register = null;
        if (lang == "asm")
        {
            var match = Register().Match(answer);
            if (!match.Success)
            {
                return null;
            }

            register = match.Groups[1].Value.ToLowerInvariant();
            answer = int.Parse(match.Groups[2].Value).ToString();
        }
        else if (!int.TryParse(answer, out var rows) || rows < 0)
        {
            return null;
        }

        // A trace question has no text of its own on the card: the explanation is the answer.
        var payload = new Payload { Lang = lang, Src = text["code"], Out = register, Answer = answer, Setup = text.GetValueOrDefault("tables") };
        var shown = prompt.Length > 0 ? $"{title}\n{prompt}" : title;
        return new ParsedCard(shown, text["why"].Trim(), Trace, JsonSerializer.Serialize(payload, Options), title);
    }

    private static (ParsedCard?, Fault?) CodeCard(string lang, string title, string prompt, Dictionary<string, string> text, Section written)
    {
        var tests = new List<object>();
        string? fn = null;
        string? register = null;
        for (var i = 0; i < written.Lines.Count; i++)
        {
            var line = written.Lines[i];
            if (string.IsNullOrWhiteSpace(line))
            {
                continue;
            }

            var offset = written.Marker + 1 + i;
            object? test = null;
            if (lang == "js")
            {
                if (ReadJs(line) is var (name, one))
                {
                    if ((fn ??= name) != name)
                    {
                        return (null, new Fault(offset, "Every test must call the same function."));
                    }

                    test = one;
                }
            }
            else if (lang == "asm")
            {
                if (ReadAsm(line) is var (name, one))
                {
                    if ((register ??= name) != name)
                    {
                        return (null, new Fault(offset, "Every test must read the same register."));
                    }

                    test = one;
                }
            }
            else
            {
                test = ReadSql(line);
            }

            if (test is null)
            {
                return (null, new Fault(offset, "This test cannot be read."));
            }

            tests.Add(test);
        }

        var payload = new Payload
        {
            Lang = lang,
            Src = text["start"],
            Fix = text["solution"],
            Fn = fn,
            Out = register,
            Setup = text.GetValueOrDefault("tables"),
            Ordered = lang == "sql" ? OrderBy().IsMatch(text["solution"]) : null,
            Tests = tests,
        };
        return (new ParsedCard(title, prompt, Code, JsonSerializer.Serialize(payload, Options), title), null);
    }

    /// <summary>accepts("1011") = false # label</summary>
    private static (string Fn, JsTest Test)? ReadJs(string line)
    {
        var call = Call().Match(line);
        if (!call.Success)
        {
            return null;
        }

        // The arguments may hold brackets of their own: take the first ")" that leaves valid JSON on both sides.
        for (var close = line.IndexOf(')', call.Length); close >= 0; close = line.IndexOf(')', close + 1))
        {
            var written = line[call.Length..close].Trim();
            var after = line[(close + 1)..].TrimStart();
            if (!after.StartsWith('=') || Json($"[{written}]") is not { } args || Value(after[1..]) is not var (want, label))
            {
                continue;
            }

            var only = args.GetArrayLength() == 1 && args[0].ValueKind == JsonValueKind.String ? args[0].GetString() : null;
            var show = label ?? (only is { Length: > 0 } ? only : written);
            return (call.Groups[1].Value, new JsTest(show, args, want));
        }

        return null;
    }

    /// <summary>ecx = 4, edx = 2 -&gt; eax = 10 # label</summary>
    private static (string Out, AsmTest Test)? ReadAsm(string line)
    {
        var parts = line.Split('#', 2);
        if (parts[0].Split("->") is not [var before, var after] || Register().Match(after) is not { Success: true } want)
        {
            return null;
        }

        var registers = new Dictionary<string, int>();
        foreach (var one in before.Split(','))
        {
            var match = Register().Match(one);
            if (!match.Success || !registers.TryAdd(match.Groups[1].Value.ToLowerInvariant(), int.Parse(match.Groups[2].Value)))
            {
                return null;
            }
        }

        var label = parts.Length > 1 ? parts[1].Trim() : before.Trim();
        return (want.Groups[1].Value.ToLowerInvariant(), new AsmTest(label, registers, int.Parse(want.Groups[2].Value)));
    }

    /// <summary>label = [["Ana"],["Cy"]]</summary>
    private static SqlTest? ReadSql(string line)
    {
        for (var equals = line.IndexOf('='); equals >= 0; equals = line.IndexOf('=', equals + 1))
        {
            var label = line[..equals].Trim();
            if (label.Length > 0 && Json(line[(equals + 1)..]) is { ValueKind: JsonValueKind.Array } rows
                && rows.EnumerateArray().All(r => r.ValueKind == JsonValueKind.Array))
            {
                return new SqlTest(label, rows);
            }
        }

        return null;
    }

    private static JsonElement? Json(string text)
    {
        try
        {
            using var document = JsonDocument.Parse(text);
            return document.RootElement.Clone();
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>One JSON value, then nothing or "# label".</summary>
    private static (JsonElement Value, string? Label)? Value(string text)
    {
        var bytes = Encoding.UTF8.GetBytes(text);
        var reader = new Utf8JsonReader(bytes);
        try
        {
            using var document = JsonDocument.ParseValue(ref reader);
            var rest = Encoding.UTF8.GetString(bytes.AsSpan((int)reader.BytesConsumed)).Trim();
            if (rest.Length > 0 && rest[0] != '#')
            {
                return null;
            }

            var label = rest.Length > 1 ? rest[1..].Trim() : null;
            return (document.RootElement.Clone(), label);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
