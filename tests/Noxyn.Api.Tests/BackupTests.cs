using Microsoft.Data.Sqlite;
using Microsoft.Extensions.Configuration;
using Noxyn.Api.Data;

namespace Noxyn.Api.Tests;

/// <summary>A clock the test moves by hand.</summary>
public sealed class FixedClock(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset Now { get; set; } = now;

    public override DateTimeOffset GetUtcNow() => Now;
}

public sealed class BackupTests : IDisposable
{
    private readonly string _dataDir = Path.Combine(Path.GetTempPath(), "noxyn-tests", Guid.NewGuid().ToString("N"));
    private readonly SqliteConnection _source = new("DataSource=:memory:");
    private readonly FixedClock _clock = new(new DateTimeOffset(2026, 3, 9, 16, 30, 0, TimeSpan.Zero)); // 00:30 on 10 March in Manila
    private readonly DatabaseBackup _backup;

    public BackupTests()
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection([new("Noxyn:DataDir", _dataDir)]).Build();
        _backup = new DatabaseBackup(new NoxynPaths(config), _clock);
        _source.Open();
        using var cmd = _source.CreateCommand();
        cmd.CommandText = "CREATE TABLE t (v TEXT); INSERT INTO t VALUES ('kept');";
        cmd.ExecuteNonQuery();
    }

    private string BackupDir => Path.Combine(_dataDir, "backups");

    private string[] BackupNames() => Directory.GetFiles(BackupDir).Select(Path.GetFileName).Order(StringComparer.Ordinal).ToArray()!;

    [Fact]
    public void Daily_backup_is_named_by_the_Manila_date_and_holds_the_data()
    {
        var file = _backup.RunDaily(_source);

        Assert.Equal(Path.Combine(BackupDir, "noxyn-2026-03-10.db"), file);
        using var copy = new SqliteConnection($"Data Source={file};Pooling=False");
        copy.Open();
        using var cmd = copy.CreateCommand();
        cmd.CommandText = "SELECT v FROM t";
        Assert.Equal("kept", cmd.ExecuteScalar());
    }

    [Fact]
    public void Daily_backup_runs_at_most_once_a_day()
    {
        Assert.NotNull(_backup.RunDaily(_source));
        _clock.Now = _clock.Now.AddHours(10);
        Assert.Null(_backup.RunDaily(_source));

        _clock.Now = _clock.Now.AddHours(14); // the next Manila day
        Assert.NotNull(_backup.RunDaily(_source));
        Assert.Equal(["noxyn-2026-03-10.db", "noxyn-2026-03-11.db"], BackupNames());
    }

    [Fact]
    public void Only_the_latest_14_backups_are_kept()
    {
        for (var day = 0; day < 16; day++)
        {
            _backup.RunDaily(_source);
            _clock.Now = _clock.Now.AddDays(1);
        }

        var names = BackupNames();
        Assert.Equal(DatabaseBackup.Keep, names.Length);
        Assert.Equal("noxyn-2026-03-12.db", names[0]);
        Assert.Equal("noxyn-2026-03-25.db", names[^1]);
    }

    [Fact]
    public void Before_restore_copies_are_kept_apart_and_never_push_out_daily_ones()
    {
        for (var day = 0; day < DatabaseBackup.Keep; day++)
        {
            _backup.RunDaily(_source);
            _clock.Now = _clock.Now.AddDays(1);
        }

        for (var i = 0; i < 7; i++)
        {
            _backup.RunBeforeRestore(_source);
            _clock.Now = _clock.Now.AddMilliseconds(1);
        }

        var names = BackupNames();
        Assert.Equal(DatabaseBackup.Keep, names.Count(n => !n.Contains("before-restore")));
        Assert.Equal(DatabaseBackup.KeepBeforeRestore, names.Count(n => n.Contains("before-restore")));
        Assert.Contains("noxyn-2026-03-24-before-restore-003000006.db", names);
        Assert.DoesNotContain("noxyn-2026-03-24-before-restore-003000000.db", names);
    }

    [Fact]
    public void Two_restores_in_the_same_second_get_separate_copies()
    {
        var first = _backup.RunBeforeRestore(_source);
        _clock.Now = _clock.Now.AddMilliseconds(250);
        var second = _backup.RunBeforeRestore(_source);

        Assert.Equal("noxyn-2026-03-10-before-restore-003000000.db", Path.GetFileName(first));
        Assert.Equal("noxyn-2026-03-10-before-restore-003000250.db", Path.GetFileName(second));
    }

    [Fact]
    public void A_finished_copy_leaves_no_temp_file()
    {
        _backup.RunDaily(_source);

        Assert.DoesNotContain(Directory.GetFiles(BackupDir), f => f.EndsWith(".tmp", StringComparison.Ordinal));
    }

    [Fact]
    public void A_failed_copy_leaves_nothing_so_the_next_start_tries_again()
    {
        Directory.CreateDirectory(BackupDir);
        using var broken = new SqliteConnection("Data Source=" + Path.Combine(_dataDir, "missing", "nope.db") + ";Mode=ReadOnly");

        Assert.ThrowsAny<SqliteException>(() => _backup.RunDaily(broken));
        Assert.Empty(Directory.GetFiles(BackupDir));
        Assert.NotNull(_backup.RunDaily(_source));
    }

    public void Dispose()
    {
        _source.Dispose();
        if (Directory.Exists(_dataDir))
        {
            Directory.Delete(_dataDir, recursive: true);
        }
    }
}

public class StartupBackupTests
{
    [Fact]
    public async Task Starting_on_an_existing_database_backs_it_up_before_migrating()
    {
        using var factory = new ApiFactory();
        using (var cmd = factory.Connection.CreateCommand())
        {
            // An existing database from before the latest migrations: only the history table and a marker.
            cmd.CommandText = """
                CREATE TABLE "__EFMigrationsHistory" ("MigrationId" TEXT PRIMARY KEY, "ProductVersion" TEXT NOT NULL);
                INSERT INTO "__EFMigrationsHistory" VALUES ('00000000000000_Old', '10.0.0');
                CREATE TABLE marker (v TEXT);
                """;
            cmd.ExecuteNonQuery();
        }

        // The old schema cannot be migrated forward, which is fine: the backup must already exist by then.
        try
        {
            await factory.CreateClient().GetAsync("/api/courses");
        }
        catch (Exception)
        {
        }

        var backup = Assert.Single(Directory.GetFiles(Path.Combine(factory.DataDir, "backups"), "noxyn-*.db"));
        using var copy = new SqliteConnection($"Data Source={backup};Pooling=False");
        copy.Open();
        using var check = copy.CreateCommand();
        check.CommandText = "SELECT count(*) FROM sqlite_master WHERE name = 'marker'";
        Assert.Equal(1L, check.ExecuteScalar());
    }

    [Fact]
    public async Task A_brand_new_database_is_not_backed_up()
    {
        using var factory = new ApiFactory();
        await factory.CreateClient().GetAsync("/api/courses");

        Assert.False(Directory.Exists(Path.Combine(factory.DataDir, "backups")));
    }
}
