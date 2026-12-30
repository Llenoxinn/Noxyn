using System.Globalization;
using System.Text.RegularExpressions;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Import;

/// <summary>A field whose value in the file is new. Kept means the owner edited the task's field, so the import leaves it.</summary>
public sealed record ImportChange(string Field, string? Current, string? Incoming, bool Kept);

/// <summary>The rules of a calendar import, without the database: guesses for new tasks and what a re-import may change.</summary>
public static partial class ImportRules
{
    [GeneratedRegex(@"\b(exams?|midterms?|finals)\b", RegexOptions.IgnoreCase)]
    private static partial Regex ExamWords();

    [GeneratedRegex(@"\bquiz(zes)?\b", RegexOptions.IgnoreCase)]
    private static partial Regex QuizWords();

    /// <summary>"CMSC 127", "CMSC127-A" and "cmsc-127" all mean CMSC 127; "ARTS 10" does not mean ARTS 1.</summary>
    public static string? GuessCourse(params string[] texts)
    {
        var codes = CourseSeed.All.Where(c => c.Type != CourseType.Practice).Select(c => c.Code);
        return codes.FirstOrDefault(code =>
        {
            var pattern = $@"(?<![A-Za-z]){string.Join(@"[\s_-]*", code.Split(' ').Select(Regex.Escape))}(?!\d)";
            return texts.Any(t => Regex.IsMatch(t, pattern, RegexOptions.IgnoreCase | RegexOptions.CultureInvariant));
        });
    }

    public static TaskType GuessType(string title)
        => QuizWords().IsMatch(title) ? TaskType.Quiz : ExamWords().IsMatch(title) ? TaskType.Exam : TaskType.Assignment;

    /// <summary>Compares the task, what the last import wrote, and the file. Empty when the file brings nothing new.</summary>
    public static List<ImportChange> Changes(TaskItem task, TaskImport last, IcsEvent incoming)
    {
        var changes = new List<ImportChange>();
        void Compare(string field, string? current, string? imported, string? next)
        {
            if (next != imported && next != current)
            {
                changes.Add(new ImportChange(field, current, next, Kept: current != imported));
            }
        }

        Compare("title", task.Title, last.Title, incoming.Title);
        Compare("details", Text(task.Details), last.Details, incoming.Details);
        Compare("dueAt", Iso(task.DueAt), Iso(last.DueAt), Iso(incoming.DueAt));
        return changes;
    }

    /// <summary>Writes the changes the owner has not overridden to the task, and remembers them as imported.</summary>
    public static void Apply(TaskItem task, TaskImport last, IcsEvent incoming, List<ImportChange> changes)
    {
        foreach (var change in changes.Where(c => !c.Kept))
        {
            switch (change.Field)
            {
                case "title":
                    task.Title = last.Title = incoming.Title;
                    break;
                case "details":
                    task.Details = last.Details = incoming.Details;
                    break;
                case "dueAt":
                    task.DueAt = last.DueAt = incoming.DueAt;
                    break;
            }
        }
    }

    /// <summary>
    /// Where the task already says what the file says, remembers that value as imported. Otherwise a value the owner typed
    /// first would look like an edit forever, and later changes in the file would be held back.
    /// </summary>
    public static void Remember(TaskItem task, TaskImport last, IcsEvent incoming)
    {
        if (task.Title == incoming.Title)
        {
            last.Title = incoming.Title;
        }

        if (Text(task.Details) == incoming.Details)
        {
            last.Details = incoming.Details;
        }

        if (Iso(task.DueAt) == Iso(incoming.DueAt))
        {
            last.DueAt = incoming.DueAt;
        }
    }

    /// <summary>The task form trims details and may send an empty string for none.</summary>
    private static string? Text(string? value) => value?.Replace("\r\n", "\n").Trim() is { Length: > 0 } text ? text : null;

    private static string? Iso(DateTime? utc) => utc?.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", CultureInfo.InvariantCulture);
}
