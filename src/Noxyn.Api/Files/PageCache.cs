namespace Noxyn.Api.Files;

/// <summary>Rendered pages and page text in the data folder. Safe to delete at any time.</summary>
public static class PageCache
{
    public const long Cap = 200 * 1024 * 1024;

    /// <summary>Drops the least recently used entries until the folder is no larger than <paramref name="cap"/> bytes.</summary>
    public static void Trim(string dir, long cap)
    {
        var files = new DirectoryInfo(dir).GetFiles().OrderByDescending(f => f.LastWriteTimeUtc).ToList();
        long total = 0;
        foreach (var file in files)
        {
            total += file.Length;
            if (total > cap)
            {
                try
                {
                    file.Delete();
                }
                catch (IOException)
                {
                    // Being read right now; the next trim gets it.
                }
            }
        }
    }
}
