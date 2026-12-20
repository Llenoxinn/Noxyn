using Microsoft.Data.Sqlite;

namespace Noxyn.Api.Data;

/// <summary>
/// Copies the database with SQLite's online backup, which is safe while the app has it open.
/// Files are named by the Manila date, keep the latest <see cref="Keep"/> copies, and live in <see cref="NoxynPaths.BackupDir"/>.
/// </summary>
public sealed class DatabaseBackup(NoxynPaths paths, TimeProvider clock)
{
    public const int Keep = 14;

    /// <summary>The owner lives in Asia/Manila (UTC+8, no DST).</summary>
    private string ManilaDate => clock.GetUtcNow().AddHours(8).ToString("yyyy-MM-dd");

    /// <summary>Makes today's backup unless one exists. Returns the new file, or null when today's was already made.</summary>
    public string? RunDaily(SqliteConnection source)
    {
        var file = Path.Combine(paths.BackupDir, $"noxyn-{ManilaDate}.db");
        if (File.Exists(file))
        {
            return null;
        }

        Copy(source, file);
        return file;
    }

    /// <summary>Always makes a copy, for example right before a restore replaces the data.</summary>
    public string RunNow(SqliteConnection source, string reason)
    {
        var time = clock.GetUtcNow().AddHours(8).ToString("HHmmss");
        var file = Path.Combine(paths.BackupDir, $"noxyn-{ManilaDate}-{reason}-{time}.db");
        Copy(source, file);
        return file;
    }

    private void Copy(SqliteConnection source, string file)
    {
        Directory.CreateDirectory(paths.BackupDir);
        var wasOpen = source.State == System.Data.ConnectionState.Open;
        if (!wasOpen)
        {
            source.Open();
        }

        try
        {
            // Pooling off, so the file handle closes at once and old copies can be pruned.
            using var target = new SqliteConnection($"Data Source={file};Pooling=False");
            target.Open();
            source.BackupDatabase(target);
        }
        finally
        {
            if (!wasOpen)
            {
                source.Close();
            }
        }

        Prune();
    }

    /// <summary>Deletes all but the newest <see cref="Keep"/> backups.</summary>
    private void Prune()
    {
        var old = new DirectoryInfo(paths.BackupDir)
            .GetFiles("noxyn-*.db")
            .OrderByDescending(f => f.LastWriteTimeUtc)
            .ThenByDescending(f => f.Name, StringComparer.Ordinal)
            .Skip(Keep);
        foreach (var file in old)
        {
            file.Delete();
        }
    }
}
