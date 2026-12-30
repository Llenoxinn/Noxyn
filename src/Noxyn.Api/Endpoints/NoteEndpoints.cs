using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Review;

namespace Noxyn.Api.Endpoints;

public record NoteInput(string? CourseCode, string? Title, string? Body, List<string>? Tags);

/// <summary>Why a ```review block in the note is not a card: the line it is wrong on, and one sentence.</summary>
public record CardProblem(int Line, string Problem);

/// <summary>One note, with what is wrong in its review blocks.</summary>
public record NoteDetail(int Id, string CourseCode, string Title, string Body, List<string> Tags, DateTime CreatedAt, DateTime UpdatedAt, List<CardProblem> CardProblems)
{
    public static NoteDetail Of(Note n) => new(n.Id, n.CourseCode, n.Title, n.Body, n.Tags, n.CreatedAt, n.UpdatedAt,
        CardParser.Read(n.Body).Broken.Select(b => new CardProblem(b.Line, b.Problem)).ToList());
}

public record NoteSummary(int Id, string CourseCode, string Title, List<string> Tags, DateTime UpdatedAt, string Excerpt, int CardCount = 0);

public static partial class NoteEndpoints
{
    private const int ExcerptLength = 160;

    [GeneratedRegex(@"^[ \t]*(`{3,}|~{3,})[^\n]*\n.*?(?:^[ \t]*\1[ \t]*$|\z)", RegexOptions.Multiline | RegexOptions.Singleline)]
    private static partial Regex FencedCode();

    /// <summary>Same pattern as PATTERN in web/src/features/notes/remarkWikiLinks.ts.</summary>
    [GeneratedRegex(@"\[\[([^\[\]\n]+?)\]\]")]
    private static partial Regex WikiLinkPattern();

    [GeneratedRegex(@"\$\$.*?\$\$", RegexOptions.Singleline)]
    private static partial Regex DisplayMath();

    [GeneratedRegex(@"\$(?=\S)([^$\n]*?\S)\$")]
    private static partial Regex InlineMath();

    [GeneratedRegex(@"\\([A-Za-z]+)")]
    private static partial Regex TexCommand();

    [GeneratedRegex(@"\|\|(.+?)\|\|")]
    private static partial Regex Spoiler();

    private static readonly Dictionary<string, string> TexSymbols = new()
    {
        ["alpha"] = "α",
        ["beta"] = "β",
        ["gamma"] = "γ",
        ["delta"] = "δ",
        ["epsilon"] = "ε",
        ["theta"] = "θ",
        ["lambda"] = "λ",
        ["mu"] = "μ",
        ["pi"] = "π",
        ["sigma"] = "σ",
        ["phi"] = "φ",
        ["varphi"] = "φ",
        ["omega"] = "ω",
    };

    [GeneratedRegex(@"\[([^\]]*)\]\([^)]*\)")]
    private static partial Regex Link();

    [GeneratedRegex(@"[#*_`~>\[\]|]")]
    private static partial Regex MarkdownSymbols();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    /// <summary>First 160 characters of the body as readable plain text: code, math blocks and Mermaid are dropped, inline math keeps its content, spoilers keep their text.</summary>
    public static string MakeExcerpt(string body)
    {
        var text = FencedCode().Replace(body.Replace("\r\n", "\n"), " ");
        text = DisplayMath().Replace(text, " ");
        text = InlineMath().Replace(text, m => TexCommand().Replace(m.Groups[1].Value, c => TexSymbols.GetValueOrDefault(c.Groups[1].Value, "")));
        text = Spoiler().Replace(text, "$1");
        text = Link().Replace(text, "$1");
        text = MarkdownSymbols().Replace(text, "");
        text = Whitespace().Replace(text, " ").Trim();
        if (text.Length <= ExcerptLength)
        {
            return text;
        }

        // Cutting between the halves of a surrogate pair would leave a broken character.
        var cut = char.IsHighSurrogate(text[ExcerptLength - 1]) ? ExcerptLength - 1 : ExcerptLength;
        return text[..cut].TrimEnd();
    }

    public static void MapNoteEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/notes");

        group.MapGet("/", async (NoxynDbContext db, string? courseCode, string? q) =>
        {
            var query = db.Notes.AsNoTracking().AsQueryable();
            if (!string.IsNullOrEmpty(courseCode))
            {
                query = query.Where(n => n.CourseCode == courseCode);
            }

            var notes = await query.OrderByDescending(n => n.UpdatedAt).ThenByDescending(n => n.Id).ToListAsync();
            if (!string.IsNullOrWhiteSpace(q))
            {
                // Filtered here because SQLite's lower() only folds ASCII, so "É" would not match "é".
                var needle = q.Trim();
                notes = notes.Where(n => n.Title.Contains(needle, StringComparison.OrdinalIgnoreCase) || n.Body.Contains(needle, StringComparison.OrdinalIgnoreCase)).ToList();
            }

            return notes.Select(ToSummary);
        });

        group.MapGet("/{id:int}", async (int id, NoxynDbContext db) =>
            await db.Notes.AsNoTracking().FirstOrDefaultAsync(n => n.Id == id) is { } note
                ? Results.Ok(NoteDetail.Of(note))
                : Results.NotFound());

        group.MapGet("/{id:int}/backlinks", async (int id, NoxynDbContext db) =>
        {
            var title = await db.Notes.AsNoTracking().Where(n => n.Id == id).Select(n => n.Title).FirstOrDefaultAsync();
            if (title is null)
            {
                return Results.NotFound();
            }

            // Same rule as the web's remarkWikiLinks: the text inside [[ ]] is trimmed and compared ignoring case.
            var wanted = title.Trim();
            var candidates = await db.Notes.AsNoTracking().Where(n => n.Id != id && n.Body.Contains("[[")).ToListAsync();
            var linking = candidates
                .Where(n => WikiLinkPattern().Matches(n.Body).Any(m => string.Equals(m.Groups[1].Value.Trim(), wanted, StringComparison.OrdinalIgnoreCase)))
                .OrderByDescending(n => n.UpdatedAt).ThenByDescending(n => n.Id)
                .Select(ToSummary);
            return Results.Ok(linking);
        });

        group.MapPost("/", async (NoteInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            var now = clock.GetUtcNow().UtcDateTime;
            var note = new Note { CourseCode = input.CourseCode!, Title = input.Title!.Trim(), CreatedAt = now, UpdatedAt = now };
            Apply(note, input);
            db.Notes.Add(note);
            await db.SaveChangesAsync();
            await CardSync.SyncAsync(db, note, now);
            await db.SaveChangesAsync();
            return Results.Created($"/api/notes/{note.Id}", NoteDetail.Of(note));
        });

        group.MapPut("/{id:int}", async (int id, NoteInput input, NoxynDbContext db, TimeProvider clock) =>
        {
            var note = await db.Notes.FindAsync(id);
            if (note is null)
            {
                return Results.NotFound();
            }

            var v = await ValidateAsync(db, input);
            if (!v.IsValid)
            {
                return v.ToResult();
            }

            Apply(note, input);
            note.UpdatedAt = clock.GetUtcNow().UtcDateTime;
            await CardSync.SyncAsync(db, note, note.UpdatedAt);
            await db.SaveChangesAsync();
            return Results.Ok(NoteDetail.Of(note));
        });

        group.MapDelete("/{id:int}", async (int id, NoxynDbContext db) =>
        {
            var note = await db.Notes.FindAsync(id);
            if (note is null)
            {
                return Results.NotFound();
            }

            db.Notes.Remove(note);
            await db.SaveChangesAsync();
            return Results.NoContent();
        });
    }

    private static NoteSummary ToSummary(Note n)
        => new(n.Id, n.CourseCode, n.Title, n.Tags, n.UpdatedAt, MakeExcerpt(n.Body), CardParser.Parse(n.Body).Count);

    private static async Task<Validator> ValidateAsync(NoxynDbContext db, NoteInput input)
    {
        var v = new Validator();
        v.Title(input.Title);
        await v.CourseCodeAsync(db, input.CourseCode, required: true);
        v.MaxLength("body", "Body", input.Body, 200_000);
        var tags = CleanTags(input.Tags);
        if (tags.Count > 20)
        {
            v.Add("tags", "A note can have at most 20 tags.");
        }

        if (tags.Any(t => t.Length > 40))
        {
            v.Add("tags", "Each tag must be 40 characters or fewer.");
        }

        return v;
    }

    /// <summary>Trims tags, drops blank ones, and keeps the first of any that differ only by case.</summary>
    private static List<string> CleanTags(List<string>? tags)
        => (tags ?? []).Where(t => !string.IsNullOrWhiteSpace(t)).Select(t => t.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList();

    private static void Apply(Note note, NoteInput input)
    {
        note.CourseCode = input.CourseCode!;
        note.Title = input.Title!.Trim();
        note.Body = input.Body ?? "";
        note.Tags = CleanTags(input.Tags);
    }
}
