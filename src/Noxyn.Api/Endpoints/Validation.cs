using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;

namespace Noxyn.Api.Endpoints;

/// <summary>Collects field errors and turns them into a 400 ValidationProblemDetails.</summary>
public class Validator
{
    private readonly Dictionary<string, List<string>> _errors = [];

    public bool IsValid => _errors.Count == 0;

    public void Add(string field, string message)
    {
        if (!_errors.TryGetValue(field, out var list))
        {
            _errors[field] = list = [];
        }

        list.Add(message);
    }

    public void Title(string? title)
    {
        if (string.IsNullOrWhiteSpace(title))
        {
            Add("title", "Title is required.");
        }
        else if (title.Trim().Length > 200)
        {
            Add("title", "Title must be 200 characters or fewer.");
        }
    }

    public void MaxLength(string field, string label, string? value, int max)
    {
        if (value is not null && value.Length > max)
        {
            Add(field, $"{label} must be {max:N0} characters or fewer.");
        }
    }

    /// <summary>An unknown course code is a validation error. Pass null to skip (optional codes).</summary>
    public async Task CourseCodeAsync(NoxynDbContext db, string? code, bool required)
    {
        if (string.IsNullOrWhiteSpace(code))
        {
            if (required)
            {
                Add("courseCode", "Course code is required.");
            }

            return;
        }

        if (!await db.Courses.AnyAsync(c => c.Code == code))
        {
            Add("courseCode", $"Unknown course code '{code}'.");
        }
    }

    public IResult ToResult() => Results.ValidationProblem(_errors.ToDictionary(e => e.Key, e => e.Value.ToArray()));
}
