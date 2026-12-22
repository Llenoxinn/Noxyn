using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;

namespace Noxyn.Api.Data;

/// <summary>
/// Copies the database with SQLite's online backup, which is safe while the app has it open.
/// Daily copies are named by the Manila date and the newest <see cref="Keep"/> are kept. Copies made right before a
/// restore are kept apart (newest <see cref="KeepBeforeRestore"/>), so restoring never pushes out a daily copy.
/// All of them live in <see cref="NoxynPaths.BackupDir"/>.
/// </summary>
public sealed partial class DatabaseBackup(NoxynPaths paths, TimeProvider clock)
{
    public const int Keep = 14;
    public const int KeepBeforeRestore = 5;

    /// <summary>The owner lives in Asia/Manila (UTC+8, no DST).</summary>
    private DateTimeOffset Manila => clock.GetUtcNow().ToOffset(TimeSpan.FromHours(8));

    [GeneratedRegex(@"^noxyn-\d{4}-\d{2}-\d{2}\.db$")]
    private static partial Regex DailyName();

    [GeneratedRegex(@"^noxyn-\d{4}-\d{2}-\d{2}-before-restore-\d{9}\.db$")]
    private static partial Regex BeforeRestoreName();

    /// <summary>Makes today's backup unless one exists. Returns the new file, or null when today's was already made.</summary>
    public string? RunDaily(SqliteConnection source)
    {
        var file = Path.Combine(paths.BackupDir, $"noxyn-{Manila:yyyy-MM-dd}.db");
        if (File.Exists(file))
        {
            return null;
        }

        Copy(source, file);
        Prune(DailyName(), Keep);
        return file;
    }

    /// <summary>Always makes a new copy, right before a restore replaces the data.</summary>
    public string RunBeforeRestore(SqliteConnection source)
    {
        var file = Path.Combine(paths.BackupDir, $"noxyn-{Manila:yyyy-MM-dd}-before-restore-{Manila:HHmmssfff}.db");
        Copy(source, file);
        Prune(BeforeRestoreName(), KeepBeforeRestore);
        return file;
    }

    /// <summary>
    /// The newest write time (UTC) of a backup, daily or before-restore, or null when there is none. It is the file's
    /// LastWriteTimeUtc, not the date in its name, so it has a time of day. Reads only.
    /// </summary>
    public DateTime? LatestAt()
        => Directory.Exists(paths.BackupDir)
            ? Directory.GetFiles(paths.BackupDir)
                .Where(f => DailyName().IsMatch(Path.GetFileName(f)) || BeforeRestoreName().IsMatch(Path.GetFileName(f)))
                .Select(f => (DateTime?)File.GetLastWriteTimeUtc(f))
                .Max()
            : null;

    /// <summary>Writes to a .tmp file and renames it only once the copy is complete, so a failed copy leaves nothing behind.</summary>
    private void Copy(SqliteConnection source, string file)
    {
        Directory.CreateDirectory(paths.BackupDir);
        var temp = file + ".tmp";
        var wasOpen = source.State == System.Data.ConnectionState.Open;
        if (!wasOpen)
        {
            source.Open();
        }

        try
        {
            // Pooling off, so the file handle closes at once and the file can be renamed and pruned.
            using (var target = new SqliteConnection($"Data Source={temp};Pooling=False"))
            {
                target.Open();
                source.BackupDatabase(target);
            }

            File.Move(temp, file);
        }
        catch
        {
            File.Delete(temp);
            throw;
        }
        finally
        {
            if (!wasOpen)
            {
                source.Close();
            }
        }
    }

    /// <summary>Deletes all but the newest <paramref name="keep"/> files of one kind. Names sort by date and time.</summary>
    private void Prune(Regex kind, int keep)
    {
        var old = Directory.GetFiles(paths.BackupDir)
            .Where(f => kind.IsMatch(Path.GetFileName(f)))
            .OrderByDescending(f => Path.GetFileName(f), StringComparer.Ordinal)
            .Skip(keep);
        foreach (var file in old)
        {
            File.Delete(file);
        }
    }
}
