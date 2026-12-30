using System.Globalization;
using System.Text.RegularExpressions;

namespace Noxyn.Api.Files;

public sealed record GradePart(string Label, int Percent);

public sealed record SyllabusDate(string Title, DateOnly Date, string Type);

/// <summary>
/// <see cref="Weeks"/> has one place per week, null where that week could not be read with confidence.
/// <see cref="UnreadWeeks"/> and <see cref="UnreadGrade"/> are rows shown word for word, because placing them would be a guess.
/// </summary>
public sealed record Syllabus(List<string?> Weeks, List<GradePart> Grade, List<SyllabusDate> Dates, List<string> UnreadWeeks, List<string> UnreadGrade);

/// <summary>
/// Reads a syllabus from the lines of its pages. It never guesses: anything that is not plainly a week row, a grading
/// table adding up to 100, or a labelled date with a year it can be sure of is left blank or out.
/// </summary>
public static partial class SyllabusParser
{
    private const int MinWeeks = 4;
    private const int MaxWeeks = 30;

    private const string Month = @"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";
    private const string Weekday = @"(?:Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat|Sun)(?:day|sday|nesday|rsday|urday)?";

    [GeneratedRegex(@"^\s*(?:week|wk)s?\.?\s*(\d{1,2})(?:\s*(?:-|–|to|&|and)\s*(\d{1,2}))?(?!\d)\s*[:.\-–—|]?\s*(.*)$", RegexOptions.IgnoreCase)]
    private static partial Regex WeekRow();

    /// <summary>A week row whose number the text reader could not make out: "Week I :", "Week :", "Week I I:".</summary>
    [GeneratedRegex(@"^\s*(?:week|wk)s?\b\.?\s*[Il|!iOoSzZ ]{0,5}[:.•·]", RegexOptions.IgnoreCase)]
    private static partial Regex UnreadNumber();

    /// <summary>What is left of a two digit number read in two pieces: "Week 1 I:".</summary>
    [GeneratedRegex(@"^[Il|!O]\s*[:.]")]
    private static partial Regex SplitNumber();

    /// <summary>A date or a range written before a week's topic: "(Feb 22)", "Feb 22-26:".</summary>
    [GeneratedRegex($@"^(?:\([^)]*\)|(?:{Month}\.?\s*\d{{1,2}}|\d{{1,2}}\s+{Month}\.?)(?:\s*[-–]\s*(?:{Month}\.?\s*)?\d{{1,2}})?(?!\w))\s*[:\-–—|]?\s*", RegexOptions.IgnoreCase)]
    private static partial Regex LeadingDate();

    [GeneratedRegex(@"^\s*(?<label>[^\d%][^%]*?)[\s.:…·\-–—(\[]*(?<![\d.])(?<percent>\d{1,3})\s*%\s*[)\]]?\s*$")]
    private static partial Regex LabelThenPercent();

    [GeneratedRegex(@"^\s*(?<percent>\d{1,3})\s*%\s*[:.\-–—]?\s+(?<label>[^%]+?)\s*$")]
    private static partial Regex PercentThenLabel();

    [GeneratedRegex(@"\b(total|pass|passing|at least|minimum|below|above)\b", RegexOptions.IgnoreCase)]
    private static partial Regex NotAPart();

    [GeneratedRegex($@"(?<!\w)(?:(?<month>{Month})\.?\s*(?<day>\d{{1,2}})(?:st|nd|rd|th)?|(?<day>\d{{1,2}})(?:st|nd|rd|th)?\s+(?<month>{Month})\.?)(?:,?\s*(?<year>20\d\d))?(?!\w)(?<range>\s*[-–—]\s*\d{{1,2}})?", RegexOptions.IgnoreCase)]
    private static partial Regex Dates();

    [GeneratedRegex(@"\b(exams?|midterms?|finals?|quiz(?:zes)?|problem\s*sets?|p-?sets?|assignments?|homework|projects?|papers?|due|deadline|labs?|exercises?|reports?|presentations?|submissions?|portfolio|defen[cs]e)\b", RegexOptions.IgnoreCase)]
    private static partial Regex Graded();

    /// <summary>A number that can only be another day of the month: not a time, a share, a count of points or a year.</summary>
    [GeneratedRegex(@"^\s*\d{1,2}(?:st|nd|rd|th)?(?!\w)(?!\s*(?:[:%]|\.\d|a\.?m\b|p\.?m\b|points?\b|pts\b))", RegexOptions.IgnoreCase)]
    private static partial Regex SecondDay();

    /// <summary>The end of a line that names a numbered item: "Quiz ", "Problem set #", "Lab no. ".</summary>
    [GeneratedRegex(@"\b(?:exam|midterm|quiz|problem\s*set|p-?set|assignment|homework|project|paper|lab|exercise|report|presentation)\s*(?:#|no\.\s*)?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex ItemName();

    [GeneratedRegex($@"^\s*(?:week|wk)\s*\d{{1,2}}\s*[:.\-–—|]?\s*|\([^)]*\)|\b{Weekday}\b[.,]?", RegexOptions.IgnoreCase)]
    private static partial Regex Noise();

    [GeneratedRegex(@"(?:\s+(?:is\s+)?(?:due|on|by|at))?[\s:,;.\-–—|]*$", RegexOptions.IgnoreCase)]
    private static partial Regex Tail();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    /// <summary>A table row comes back from the text reader as separate pieces: joins the ones on the same height.</summary>
    public static List<string> MergeRows(PageText page)
    {
        var rows = new List<List<TextLine>>();
        foreach (var line in page.Lines.OrderBy(l => l.Y + l.H / 2))
        {
            var last = rows.Count > 0 ? rows[^1][0] : null;
            if (last is not null && Math.Abs(line.Y + line.H / 2 - (last.Y + last.H / 2)) < Math.Min(line.H, last.H) * 0.6)
            {
                rows[^1].Add(line);
            }
            else
            {
                rows.Add([line]);
            }
        }

        return rows.Select(r => string.Join(' ', r.OrderBy(l => l.X).Select(l => l.Text))).ToList();
    }

    public static Syllabus Parse(IReadOnlyList<string> lines, DateOnly? start, DateOnly? end)
    {
        var (weeks, unreadWeeks) = Weeks(lines);
        var (grade, unreadGrade) = Grade(lines);
        return new(weeks, grade, DatesIn(lines, start, end), unreadWeeks, unreadGrade);
    }

    private sealed record Row(int Line, int First, int Last, string Topic);

    /// <summary>
    /// A week is placed only when its row has a plain number that counts up with the rows around it. A plan needs
    /// <see cref="MinWeeks"/> such weeks starting at 1 or 2, and ends where three weeks in a row are missing. Week rows that
    /// could not be placed come back word for word, as do other lines inside the plan when a week is blank.
    /// </summary>
    private static (List<string?> Weeks, List<string> Unread) Weeks(IReadOnlyList<string> lines)
    {
        var rows = new List<Row>();
        var unread = new SortedSet<int>();
        for (var i = 0; i < lines.Count; i++)
        {
            var row = WeekRow().Match(lines[i]);
            if (!row.Success)
            {
                if (UnreadNumber().IsMatch(lines[i]))
                {
                    unread.Add(i);
                }

                continue;
            }

            var first = int.Parse(row.Groups[1].Value, CultureInfo.InvariantCulture);
            var last = row.Groups[2].Success ? int.Parse(row.Groups[2].Value, CultureInfo.InvariantCulture) : first;
            var topic = Unmarked(LeadingDate().Replace(Unmarked(row.Groups[3].Value), ""));
            if (!topic.Any(char.IsLetter) || SplitNumber().IsMatch(topic) || first < 1 || last < first || last > MaxWeeks)
            {
                unread.Add(i);
                continue;
            }

            rows.Add(new Row(i, first, last, topic));
        }

        var counting = Counting(rows);
        var placed = new List<Row>();
        foreach (var row in counting)
        {
            if (placed.Count == 0 ? row.First > 2 : row.First - placed[^1].Last > 3)
            {
                break;
            }

            placed.Add(row);
        }

        if (placed.Sum(r => r.Last - r.First + 1) < MinWeeks)
        {
            // No plan to draw, so every week row comes back as read.
            return ([], rows.Select(r => r.Line).Concat(unread).Order().Select(i => lines[i]).ToList());
        }

        var weeks = new List<string?>(new string?[placed[^1].Last]);
        foreach (var row in placed)
        {
            for (var week = row.First; week <= row.Last; week++)
            {
                weeks[week - 1] = row.Topic;
            }
        }

        // A row that repeats a placed one says nothing new.
        foreach (var row in rows.Except(placed).Where(r => !placed.Any(p => p.First == r.First && p.Topic == r.Topic)))
        {
            unread.Add(row.Line);
        }

        if (weeks.Contains(null))
        {
            for (var i = placed[0].Line + 1; i < placed[^1].Line; i++)
            {
                if (lines[i].Any(char.IsLetter) && !WeekRow().IsMatch(lines[i]))
                {
                    unread.Add(i);
                }
            }
        }

        return (weeks, unread.Select(i => lines[i]).ToList());
    }

    /// <summary>The longest run of rows, in page order, whose week numbers only go up.</summary>
    private static List<Row> Counting(List<Row> rows)
    {
        var runs = new List<List<Row>>();
        foreach (var row in rows)
        {
            var before = runs.Where(r => r[^1].Last < row.First).MaxBy(r => r.Count);
            runs.Add(before is null ? [row] : [.. before, row]);
        }

        return runs.MaxBy(r => r.Count) ?? [];
    }

    private static string Unmarked(string topic)
    {
        var start = 0;
        while (start < topic.Length && !char.IsLetterOrDigit(topic[start]) && topic[start] != '(')
        {
            start++;
        }

        return topic[start..].TrimEnd();
    }

    private static GradePart? Part(string line)
    {
        var match = LabelThenPercent().Match(line);
        if (!match.Success)
        {
            match = PercentThenLabel().Match(line);
        }

        if (!match.Success)
        {
            return null;
        }

        var label = match.Groups["label"].Value.Trim().TrimEnd('(', '[', ':', '.', '-', '–').Trim();
        var percent = int.Parse(match.Groups["percent"].Value, CultureInfo.InvariantCulture);
        return label.Length is > 1 and <= 60 && label.Any(char.IsLetter) && percent is > 0 and <= 100 && !NotAPart().IsMatch(label)
            ? new GradePart(label, percent)
            : null;
    }

    /// <summary>
    /// The first unbroken run of "label NN%" lines that adds up to 100. When there is none, two or more such lines come back
    /// word for word instead.
    /// </summary>
    private static (List<GradePart> Grade, List<string> Unread) Grade(IReadOnlyList<string> lines)
    {
        var run = new List<GradePart>();
        var seen = new List<string>();
        foreach (var line in lines.Append(""))
        {
            if (Part(line) is { } part)
            {
                run.Add(part);
                seen.Add(line);
                continue;
            }

            if (run.Count >= 2 && run.Sum(p => p.Percent) == 100)
            {
                return (run, []);
            }

            run = [];
        }

        return ([], seen.Count >= 2 ? seen : []);
    }

    private static List<SyllabusDate> DatesIn(IReadOnlyList<string> lines, DateOnly? start, DateOnly? end)
    {
        var found = new List<SyllabusDate>();
        foreach (var line in lines)
        {
            var dates = Dates().Matches(line);
            if (dates.Count != 1 || OneReading(line, dates[0]) is not { } match || match.Groups["range"].Success || Resolve(match, start, end) is not { } date)
            {
                continue;
            }

            // The label is what comes before the date, or after it when the line starts with the date.
            var before = Clean(line[..match.Index]);
            var title = Graded().IsMatch(before) ? before : Clean(line[(match.Index + match.Length)..]);
            if (title.Length > 120 || !Graded().IsMatch(title) || found.Any(f => f.Date == date && f.Title == title))
            {
                continue;
            }

            found.Add(new SyllabusDate(title, date, TypeOf(title)));
        }

        return found.OrderBy(f => f.Date).ToList();
    }

    /// <summary>
    /// "Quiz 1 Feb 22" holds "1 Feb" and "Feb 22". The month goes with the day after it when the number before it numbers
    /// an item ("Quiz 1"); anywhere else the line can be read two ways, and null leaves it out.
    /// </summary>
    private static Match? OneReading(string line, Match date)
    {
        var day = date.Groups["day"];
        var month = date.Groups["month"];
        if (day.Index > month.Index || !SecondDay().IsMatch(line[(date.Index + date.Length)..]))
        {
            return date;
        }

        return ItemName().IsMatch(line[..day.Index]) ? Dates().Match(line, month.Index) : null;
    }

    private static string Clean(string text)
    {
        var cleaned = Spaces().Replace(Noise().Replace(text, " "), " ").Trim().TrimStart(':', '-', '–', '—', '|', ',', '.').Trim();
        return Tail().Replace(cleaned, "").Trim();
    }

    private static string TypeOf(string title)
    {
        bool Has(string pattern) => Regex.IsMatch(title, pattern, RegexOptions.IgnoreCase);
        return Has(@"\bquiz") ? "quiz"
            : Has(@"\b(project|defen[cs]e)") ? "project"
            : Has(@"\b(paper|report|portfolio)") ? "assignment"
            : Has(@"\b(exam|midterm|final)") ? "exam"
            : "assignment";
    }

    /// <summary>The year is the one written, or the one that puts the day inside the semester. Otherwise the date is left out.</summary>
    private static DateOnly? Resolve(Match match, DateOnly? start, DateOnly? end)
    {
        var month = DateTime.ParseExact(match.Groups["month"].Value[..3], "MMM", CultureInfo.InvariantCulture, DateTimeStyles.None).Month;
        var day = int.Parse(match.Groups["day"].Value, CultureInfo.InvariantCulture);
        DateOnly? On(int year) => day >= 1 && day <= DateTime.DaysInMonth(year, month) ? new DateOnly(year, month, day) : null;

        if (match.Groups["year"].Success)
        {
            return On(int.Parse(match.Groups["year"].Value, CultureInfo.InvariantCulture));
        }

        if (start is not { } first || end is not { } last)
        {
            return null;
        }

        return new[] { first.Year, last.Year }.Select(On).FirstOrDefault(d => d >= first && d <= last);
    }
}
