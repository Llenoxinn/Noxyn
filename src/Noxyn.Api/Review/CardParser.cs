using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

namespace Noxyn.Api.Review;

public record ParsedCard(string Question, string Answer);

/// <summary>
/// Flashcards from plain text. Mirrors web/src/features/notes/parseCards.ts: a line starting "Q:" then a line
/// starting "A:". A question runs until "A:"; an answer runs until a blank line or the next "Q:". A "Q:"
/// without an "A:" is dropped. Fenced code blocks are skipped.
/// </summary>
public static partial class CardParser
{
    [GeneratedRegex(@"^\s*(```|~~~)")]
    private static partial Regex Fence();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    public static List<ParsedCard> Parse(string markdown)
    {
        var cards = new List<ParsedCard>();
        List<string>? question = null;
        List<string>? answer = null;
        var fenced = false;

        void Finish()
        {
            if (question is not null && answer is not null)
            {
                cards.Add(new ParsedCard(string.Join('\n', question).Trim(), string.Join('\n', answer).Trim()));
            }

            question = null;
            answer = null;
        }

        foreach (var line in markdown.Split('\n').Select(l => l.TrimEnd('\r')))
        {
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
        return cards.Where(c => c.Question.Length > 0 && c.Answer.Length > 0).ToList();
    }

    /// <summary>sha1(noteId + ":" + normalized question) as lowercase hex. Normalized = trimmed, whitespace collapsed, lower case.</summary>
    public static string CardKey(int noteId, string question)
    {
        var normalized = Whitespace().Replace(question.Trim(), " ").ToLowerInvariant();
        return Convert.ToHexStringLower(SHA1.HashData(Encoding.UTF8.GetBytes($"{noteId}:{normalized}")));
    }
}
