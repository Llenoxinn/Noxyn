using System.IO.Compression;
using System.Text.Json;
using System.Text.RegularExpressions;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Files;

public sealed class TooLargeException : Exception;

public sealed class FileInUseException() : Exception("Close this file in the other program first, then try again.");

/// <summary>What a deleted file leaves behind, so Undo can put it back.</summary>
public sealed record Trashed(StoredFile File, List<FileHighlight> Highlights);

/// <summary>
/// The copies on disk, in "files" in the data folder. Every name in there is made by the server (a GUID and a known
/// extension); the owner's file name is data and never becomes part of a path.
/// </summary>
public sealed partial class FileStore(NoxynPaths paths, IConfiguration config)
{
    public static readonly string[] Kinds = ["pdf", "pptx", "ppt", "docx", "doc"];

    private static readonly byte[] PdfMagic = "%PDF-"u8.ToArray();
    private static readonly byte[] ZipMagic = [0x50, 0x4B, 0x03, 0x04];
    private static readonly byte[] OleMagic = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1];

    public long MaxBytes => config.GetValue<long?>("Noxyn:MaxFileBytes") ?? 100 * 1024 * 1024;

    public string Dir => Path.Combine(paths.DataDir, "files");

    private string TrashDir => Path.Combine(paths.DataDir, "files-trash");

    [GeneratedRegex(@"\A[0-9a-f]{32}\.(pdf|pptx|ppt|docx|doc)\z")]
    private static partial Regex StoredName();

    public static bool IsStoredName(string? name, string? kind) => name is not null && StoredName().IsMatch(name) && name.EndsWith($".{kind}", StringComparison.Ordinal);

    /// <summary>The full path of a copy, or null when the name is not one the server makes.</summary>
    public string? PathOf(string storedName) => StoredName().IsMatch(storedName) ? Path.GetFullPath(Path.Combine(Dir, storedName)) : null;

    public bool Exists(StoredFile file) => PathOf(file.StoredName) is { } path && File.Exists(path);

    /// <summary>Streams a body to a new copy. Returns its name and size, or null when the content is not that kind of file.</summary>
    public async Task<(string Name, long Size)?> SaveAsync(Stream body, string kind, CancellationToken ct)
    {
        Directory.CreateDirectory(Dir);
        var name = $"{Guid.NewGuid():N}.{kind}";
        var path = Path.Combine(Dir, name);
        var part = path + ".part";
        try
        {
            long size = 0;
            await using (var target = File.Create(part))
            {
                var buffer = new byte[81920];
                int read;
                while ((read = await body.ReadAsync(buffer, ct)) > 0)
                {
                    size += read;
                    if (size > MaxBytes)
                    {
                        throw new TooLargeException();
                    }

                    await target.WriteAsync(buffer.AsMemory(0, read), ct);
                }
            }

            if (!Matches(part, kind))
            {
                return null;
            }

            File.Move(part, path);
            MarkAsDownloaded(path);
            return (name, size);
        }
        finally
        {
            File.Delete(part);
        }
    }

    /// <summary>The first bytes, and for the new Office formats the main part inside, have to fit the extension.</summary>
    private static bool Matches(string path, string kind)
    {
        var head = new byte[8];
        int length;
        using (var stream = File.OpenRead(path))
        {
            length = stream.ReadAtLeast(head, head.Length, throwOnEndOfStream: false);
        }

        bool Starts(byte[] magic) => head.AsSpan(0, length).StartsWith(magic);
        return kind switch
        {
            "pdf" => Starts(PdfMagic),
            "ppt" or "doc" => Starts(OleMagic),
            "pptx" => Starts(ZipMagic) && Contains(path, "ppt/presentation.xml"),
            "docx" => Starts(ZipMagic) && Contains(path, "word/document.xml"),
            _ => false,
        };
    }

    private static bool Contains(string zip, string entry)
    {
        try
        {
            using var archive = ZipFile.OpenRead(zip);
            return archive.GetEntry(entry) is not null;
        }
        catch (InvalidDataException)
        {
            return false;
        }
    }

    /// <summary>Marks the copy as coming from outside, so Office opens it in Protected View, as it would the download.</summary>
    private static void MarkAsDownloaded(string path)
    {
        if (!OperatingSystem.IsWindows())
        {
            return;
        }

        try
        {
            File.WriteAllText(path + ":Zone.Identifier", "[ZoneTransfer]\r\nZoneId=3\r\n");
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or NotSupportedException)
        {
            // A drive without NTFS streams: the file still works.
        }
    }

    /// <summary>Removes a copy nothing points to any more. One another program holds stays on disk, unused.</summary>
    public void Delete(string storedName)
    {
        try
        {
            if (PathOf(storedName) is { } path)
            {
                File.Delete(path);
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
        }
    }

    /// <summary>Moves a deleted file's copy and rows aside. Returns the id Undo asks for. All of it, or nothing.</summary>
    public string Trash(Trashed trashed)
    {
        Directory.CreateDirectory(TrashDir);
        var id = Guid.NewGuid().ToString("N");
        var record = Record(id);
        File.WriteAllText(record + ".part", JsonSerializer.Serialize(trashed));
        File.Move(record + ".part", record);
        if (Exists(trashed.File))
        {
            try
            {
                File.Move(PathOf(trashed.File.StoredName)!, Path.Combine(TrashDir, trashed.File.StoredName));
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
                File.Delete(record);
                throw new FileInUseException();
            }
        }

        return id;
    }

    /// <summary>
    /// The rows of a deleted file, with its copy back in place; null when there is no such delete. The record stays until
    /// <see cref="Forget"/>, so an Undo that cannot be saved can be tried again.
    /// </summary>
    public Trashed? Untrash(string id)
    {
        if (!Guid.TryParseExact(id, "N", out _) || !File.Exists(Record(id)) || Read(Record(id)) is not { } trashed)
        {
            return null;
        }

        var copy = Path.Combine(TrashDir, trashed.File.StoredName);
        if (File.Exists(copy))
        {
            Directory.CreateDirectory(Dir);
            File.Move(copy, PathOf(trashed.File.StoredName)!, overwrite: true);
        }

        return trashed;
    }

    public void Forget(string id)
    {
        if (Guid.TryParseExact(id, "N", out _))
        {
            File.Delete(Record(id));
        }
    }

    /// <summary>
    /// Removes what was deleted more than 30 days ago, like deleted tasks. It runs at the start, so a record that is
    /// damaged, or that something holds open, is left for next time and never stops the app.
    /// </summary>
    public void PurgeTrash(DateTime now)
    {
        if (!Directory.Exists(TrashDir))
        {
            return;
        }

        foreach (var record in Directory.GetFiles(TrashDir, "*.json"))
        {
            try
            {
                if (File.GetLastWriteTimeUtc(record) < now.AddDays(-30) && Read(record) is { } trashed)
                {
                    File.Delete(Path.Combine(TrashDir, trashed.File.StoredName));
                    File.Delete(record);
                }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
            {
            }
        }
    }

    private string Record(string id) => Path.Combine(TrashDir, $"{Guid.ParseExact(id, "N"):N}.json");

    /// <summary>A trash record, or null when it is not one: cut off, emptied, or naming a file the server did not make.</summary>
    private static Trashed? Read(string record)
    {
        try
        {
            var trashed = JsonSerializer.Deserialize<Trashed>(File.ReadAllText(record));
            return trashed is { File.StoredName: { } name, Highlights: not null } && StoredName().IsMatch(name) ? trashed : null;
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
