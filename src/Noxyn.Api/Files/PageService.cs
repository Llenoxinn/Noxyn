using System.Text.Json;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Files;

/// <summary>Rendered pages and page text, kept in "pages" in the data folder so a page is read once.</summary>
public sealed class PageService(IPdfReader reader, FileStore store, NoxynPaths paths)
{
    private const int Width = 1400;
    private const int SyllabusPages = 30;

    private readonly SemaphoreSlim _oneAtATime = new(1, 1);

    private string Dir => Path.Combine(paths.DataDir, "pages");

    public async Task<byte[]> ImageAsync(StoredFile file, int page, CancellationToken ct)
    {
        var path = await CachedAsync(file, $"{page}.png", target => reader.RenderAsync(store.PathOf(file.StoredName)!, page, Width, target, ct), ct);
        return await File.ReadAllBytesAsync(path, ct);
    }

    public async Task<PageText> TextAsync(StoredFile file, int page, CancellationToken ct)
        => (await ReadAsync(file, $"{page}.json", page, page, ct)).FirstOrDefault() ?? new PageText(page, 0, 0, []);

    /// <summary>The text of the first pages of a syllabus, one line per table row.</summary>
    public async Task<List<string>> LinesAsync(StoredFile file, CancellationToken ct)
        => (await ReadAsync(file, "syllabus.json", 1, Math.Min(file.PageCount ?? SyllabusPages, SyllabusPages), ct)).SelectMany(SyllabusParser.MergeRows).ToList();

    private async Task<List<PageText>> ReadAsync(StoredFile file, string key, int first, int last, CancellationToken ct)
    {
        var path = await CachedAsync(file, key, async target =>
        {
            var pages = await reader.ReadAsync(store.PathOf(file.StoredName)!, first, last, ct);
            await File.WriteAllTextAsync(target, JsonSerializer.Serialize(pages), ct);
        }, ct);
        return JsonSerializer.Deserialize<List<PageText>>(await File.ReadAllTextAsync(path, ct))!;
    }

    /// <summary>One at a time; written beside and then moved, so a half-made file is never served.</summary>
    private async Task<string> CachedAsync(StoredFile file, string key, Func<string, Task> make, CancellationToken ct)
    {
        var path = Path.Combine(Dir, $"{Path.GetFileNameWithoutExtension(file.StoredName)}-{key}");
        await _oneAtATime.WaitAsync(ct);
        try
        {
            if (File.Exists(path))
            {
                File.SetLastWriteTimeUtc(path, DateTime.UtcNow);
                return path;
            }

            Directory.CreateDirectory(Dir);
            var part = path + ".part";
            try
            {
                await make(part);
                File.Move(part, path, overwrite: true);
            }
            finally
            {
                File.Delete(part);
            }

            PageCache.Trim(Dir, PageCache.Cap);
            return path;
        }
        finally
        {
            _oneAtATime.Release();
        }
    }
}
