namespace Noxyn.Api.Files;

/// <summary>One line of text on a page; the box is in fractions of the page.</summary>
public sealed record TextLine(string Text, double X, double Y, double W, double H);

/// <summary>A page's text and its size in the pixels it was read at (for the aspect ratio).</summary>
public sealed record PageText(int Page, int Width, int Height, List<TextLine> Lines);

public enum PdfError
{
    Damaged,
    Password,
    NoTextReader,
    Timeout,
    Unavailable,
}

public sealed class PdfException(PdfError error) : Exception(Say(error))
{
    public PdfError Error { get; } = error;

    private static string Say(PdfError error) => error switch
    {
        PdfError.Damaged => "This PDF is damaged, so Noxyn cannot read it.",
        PdfError.Password => "This PDF needs a password. Save a copy without one and add that.",
        PdfError.NoTextReader => "Windows has no text reader for your language, so this page has no text.",
        PdfError.Timeout => "Reading this PDF took too long.",
        _ => "Windows' PDF reader did not start.",
    };
}

/// <summary>Windows' PDF renderer and text reader, behind an interface so tests do not need them. Paths must be server-made.</summary>
public interface IPdfReader
{
    Task<int> PageCountAsync(string pdf, CancellationToken ct);
    Task RenderAsync(string pdf, int page, int width, string png, CancellationToken ct);
    Task<List<PageText>> ReadAsync(string pdf, int firstPage, int lastPage, CancellationToken ct);
}

/// <summary>Opens a stored copy in the program Windows uses for it.</summary>
public interface IFileOpener
{
    void Open(string path);
}
