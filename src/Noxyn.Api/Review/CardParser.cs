using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Noxyn.Api.Review;

/// <summary>
/// Kind is "card", "code" or "trace"; Payload is the JSON of a code question. A block's card is keyed by its Title,
/// and Nth counts the blocks of a note that share one.
/// </summary>
public record ParsedCard(string Question, string Answer, string Kind = "card", string? Payload = null, string? Title = null, int Nth = 1);

/// <summary>
/// A block that gives no card: the line of the note, and why. Title is null when it is unclear which question this is
/// (no title, or no closing fence); Kind is null when the fence line does not say.
/// </summary>
public record BrokenBlock(int Line, string Problem, string? Title, string? Kind, int Nth);

public record ParsedNote(List<ParsedCard> Cards, List<BrokenBlock> Broken);

/// <summary>
/// Flashcards from plain text. Mirrors web/src/features/notes/parseCards.ts: a line starting "Q:" then a line
/// starting "A:". A question runs until "A:"; an answer runs until a blank line or the next "Q:". A "Q:"
/// without an "A:" is dropped. Fenced code blocks are skipped, except that a ```review block is one code question
/// (<see cref="BlockParser"/>).
/// </summary>
public static partial class CardParser
{
    [GeneratedRegex(@"^\s*(```|~~~)")]
    private static partial Regex Fence();

    [GeneratedRegex(@"^(\s*)(`{3,}|~{3,})\s*review(?:\s+(.*))?$")]
    private static partial Regex ReviewFence();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    public static List<ParsedCard> Parse(string markdown) => Read(markdown).Cards;

    public static ParsedNote Read(string markdown)
    {
        var broken = new List<BrokenBlock>();
        // How many blocks so far have each title, broken ones too, so mending or breaking one never renumbers another.
        var titles = new Dictionary<string, int>();
        // The fence line of each block card, for the one problem only the whole note can show.
        var fences = new Dictionary<ParsedCard, int>(ReferenceEqualityComparer.Instance);
        var openedAt = 0;
        var cards = new List<ParsedCard>();
        List<string>? question = null;
        List<string>? answer = null;
        var fenced = false;
        // The open ```review block: its fence line and the lines inside it so far.
        Match? block = null;
        var inside = new List<string>();

        void Finish()
        {
            if (question is not null && answer is not null)
            {
                cards.Add(new ParsedCard(string.Join('\n', question).Trim(), string.Join('\n', answer).Trim()));
            }

            question = null;
            answer = null;
        }

        int Count(string? title) => title is null ? 1 : titles[Normalize(title)] = titles.GetValueOrDefault(Normalize(title)) + 1;

        void Unclosed()
        {
            var read = BlockParser.Parse(block!.Groups[3].Value, inside);
            Count(read.Title);
            broken.Add(new BrokenBlock(openedAt, "The block is not closed.", null, read.Kind, 1));
            block = null;
            inside.Clear();
        }

        var number = 0;
        foreach (var line in markdown.Split('\n').Select(l => l.TrimEnd('\r')))
        {
            number++;

            // Another review fence inside a block means the block above was never closed.
            if (block is not null && ReviewFence().Match(line) is { Success: true } next
                && next.Groups[2].Value[0] == block.Groups[2].Value[0] && next.Groups[2].Length >= block.Groups[2].Length)
            {
                Unclosed();
            }

            if (block is not null)
            {
                var (indent, fence) = (block.Groups[1].Length, block.Groups[2].Value);
                var trimmed = line.Trim();
                if (trimmed.Length >= fence.Length && trimmed.All(c => c == fence[0]))
                {
                    var read = BlockParser.Parse(block.Groups[3].Value, inside);
                    var nth = Count(read.Title);
                    if (read.Card is { } made)
                    {
                        var card = made with { Nth = nth };
                        cards.Add(card);
                        fences[card] = openedAt;
                    }
                    else
                    {
                        broken.Add(new BrokenBlock(openedAt + 1 + read.Offset, read.Problem!, read.Title, read.Kind, nth));
                    }

                    block = null;
                    inside.Clear();
                }
                else
                {
                    // A block indented inside a list loses that indent, no more.
                    inside.Add(line[Math.Min(indent, line.Length - line.TrimStart().Length)..]);
                }

                continue;
            }

            if (!fenced && ReviewFence().Match(line) is { Success: true } opening)
            {
                Finish();
                block = opening;
                openedAt = number;
                continue;
            }

            if (Fence().IsMatch(line))
            {
                fenced = !fenced;
                Finish();
                continue;
            }

            if (fenced)
            {
                continue;
            }

            if (line.StartsWith("Q:", StringComparison.Ordinal))
            {
                Finish();
                question = [line[2..].Trim()];
            }
            else if (line.StartsWith("A:", StringComparison.Ordinal) && question is not null && answer is null)
            {
                answer = [line[2..].Trim()];
            }
            else if (line.Trim().Length == 0)
            {
                Finish();
            }
            else if (answer is not null)
            {
                answer.Add(line.Trim());
            }
            else
            {
                question?.Add(line.Trim());
            }
        }

        Finish();
        if (block is not null)
        {
            Unclosed();
        }

        var kept = new List<ParsedCard>();
        var complete = cards.Where(c => c.Kind != "card" || (c.Question.Length > 0 && c.Answer.Length > 0)).ToList();
        var questions = complete.Where(c => c.Kind == "card").Select(c => Normalize(c.Question)).ToHashSet();
        foreach (var card in complete)
        {
            if (card.Kind != "card" && questions.Contains(Normalize(card.Title!)))
            {
                // A Q: card keeps its key and progress wherever it stands, so no block may share its title.
                broken.Add(new BrokenBlock(fences[card], "A Q: card in this note has the same title, so this block is not a card.", card.Title, card.Kind, card.Nth));
                continue;
            }

            kept.Add(card);
        }

        return new ParsedNote(kept, broken.OrderBy(b => b.Line).ToList());
    }

    /// <summary>sha1(noteId + ":" + normalized question) as lowercase hex. Normalized = trimmed, whitespace collapsed, lower case.</summary>
    public static string CardKey(int noteId, string question) => CardKey(noteId, question, 1);

    /// <summary>
    /// The second and later blocks with one title add their order among them. No question normalizes to two lines, so
    /// this cannot meet another question's key.
    /// </summary>
    public static string CardKey(int noteId, string question, int nth)
    {
        var text = nth > 1 ? $"{noteId}:{Normalize(question)}\n{nth}" : $"{noteId}:{Normalize(question)}";
        return Convert.ToHexStringLower(SHA1.HashData(Encoding.UTF8.GetBytes(text)));
    }

    private static string Normalize(string question) => Whitespace().Replace(question.Trim(), " ").ToLowerInvariant();
}
