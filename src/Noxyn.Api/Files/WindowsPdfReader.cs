using System.Diagnostics;
using System.Text;
using System.Text.Json;

namespace Noxyn.Api.Files;

/// <summary>
/// Runs noxyn-pdf.ps1 in Windows PowerShell 5.1, one call at a time (each takes about 150 MB), and stops it when it
/// takes too long. Arguments go as a list, never a joined string, and every path in them is one the server made.
/// </summary>
public sealed class WindowsPdfReader(TimeSpan? timeout = null) : IPdfReader
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly TimeSpan _timeout = timeout ?? TimeSpan.FromSeconds(120);
    private readonly SemaphoreSlim _oneAtATime = new(1, 1);

    private sealed record Output(int Pages, List<PageText>? Read);

    public static string Script => Path.Combine(AppContext.BaseDirectory, "Files", "noxyn-pdf.ps1");

    private static string PowerShell => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.System), "WindowsPowerShell", "v1.0", "powershell.exe");

    public async Task<int> PageCountAsync(string pdf, CancellationToken ct)
        => (await RunAsync(ct, "-Mode", "count", "-Pdf", pdf)).Pages;

    public Task RenderAsync(string pdf, int page, int width, string png, CancellationToken ct)
        => RunAsync(ct, "-Mode", "render", "-Pdf", pdf, "-Page", $"{page}", "-Width", $"{width}", "-Out", png);

    public async Task<List<PageText>> ReadAsync(string pdf, int firstPage, int lastPage, CancellationToken ct)
        => (await RunAsync(ct, "-Mode", "read", "-Pdf", pdf, "-Page", $"{firstPage}", "-LastPage", $"{lastPage}", "-Width", "1400")).Read ?? [];

    /// <summary>Why the text reader cannot run here, or null when it can.</summary>
    public static async Task<string?> UnavailableAsync()
    {
        try
        {
            await new WindowsPdfReader().RunAsync(CancellationToken.None, "-Mode", "probe");
            return null;
        }
        catch (PdfException ex)
        {
            return ex.Message;
        }
    }

    private async Task<Output> RunAsync(CancellationToken ct, params string[] arguments)
    {
        var start = new ProcessStartInfo(PowerShell)
        {
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        // Bypass applies to this one process and this shipped script; without it a default Windows refuses .ps1 files.
        foreach (var argument in (string[])["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", Script, .. arguments])
        {
            start.ArgumentList.Add(argument);
        }

        // A PowerShell 7 parent hands down a module path that breaks Windows PowerShell 5.1.
        start.Environment.Remove("PSModulePath");

        await _oneAtATime.WaitAsync(ct);
        try
        {
            using var process = Start(start);
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limit.CancelAfter(_timeout);
            var output = process.StandardOutput.ReadToEndAsync(limit.Token);
            var error = process.StandardError.ReadToEndAsync(limit.Token);
            try
            {
                await process.WaitForExitAsync(limit.Token);
                await error;
                return process.ExitCode switch
                {
                    0 => JsonSerializer.Deserialize<Output>(await output, Json)!,
                    2 => throw new PdfException(PdfError.Damaged),
                    3 => throw new PdfException(PdfError.Password),
                    4 => throw new PdfException(PdfError.NoTextReader),
                    _ => throw new PdfException(PdfError.Unavailable),
                };
            }
            catch (OperationCanceledException)
            {
                process.Kill(entireProcessTree: true);
                ct.ThrowIfCancellationRequested();
                throw new PdfException(PdfError.Timeout);
            }
        }
        finally
        {
            _oneAtATime.Release();
        }
    }

    private static Process Start(ProcessStartInfo start)
    {
        try
        {
            return Process.Start(start) ?? throw new PdfException(PdfError.Unavailable);
        }
        catch (System.ComponentModel.Win32Exception)
        {
            throw new PdfException(PdfError.Unavailable);
        }
    }
}

/// <summary>Opens a file the way a double click would.</summary>
public sealed class ShellFileOpener : IFileOpener
{
    public void Open(string path) => Process.Start(new ProcessStartInfo(path) { UseShellExecute = true })?.Dispose();
}
