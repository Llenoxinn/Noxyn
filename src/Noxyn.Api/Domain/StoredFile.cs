namespace Noxyn.Api.Domain;

/// <summary>
/// A syllabus or module kept in the data folder. <see cref="Name"/> is what the owner's file was called and is only ever
/// shown; the copy on disk is <see cref="StoredName"/>, a name the server made.
/// </summary>
public class StoredFile
{
    public int Id { get; set; }
    public string CourseCode { get; set; } = "";
    public string Name { get; set; } = "";

    /// <summary>"pdf", "pptx", "ppt", "docx" or "doc".</summary>
    public string Kind { get; set; } = "";
    public int? Week { get; set; }
    public bool IsSyllabus { get; set; }

    /// <summary>Null when the pages could not be counted (not a PDF, or the reader was unavailable).</summary>
    public int? PageCount { get; set; }

    /// <summary>The page last open; 0 means never opened.</summary>
    public int CurrentPage { get; set; }
    public string StoredName { get; set; } = "";
    public long Size { get; set; }
    public DateTime AddedAt { get; set; }
}

/// <summary>A marked passage. Kept in the database, never written into the file.</summary>
public class FileHighlight
{
    public int Id { get; set; }
    public int FileId { get; set; }
    public int Page { get; set; }
    public string Text { get; set; } = "";

    /// <summary>Boxes over the page as x, y, width, height quadruples, each a fraction of the page.</summary>
    public List<double> Position { get; set; } = [];
    public DateTime CreatedAt { get; set; }
}
