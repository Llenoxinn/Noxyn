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
    public void Run_now_always_makes_a_new_copy_with_its_reason()
    {
        _backup.RunDaily(_source);
        var file = _backup.RunNow(_source, "before-restore");

        Assert.Equal("noxyn-2026-03-10-before-restore-003000.db", Path.GetFileName(file));
        Assert.Equal(2, BackupNames().Length);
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

public class StartupBackupTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    [Fact]
    public async Task Starting_the_api_makes_the_days_backup_in_the_data_folder()
    {
        await factory.CreateClient().GetAsync("/api/courses");

        var backups = Directory.GetFiles(Path.Combine(factory.DataDir, "backups"), "noxyn-*.db");
        Assert.Single(backups);
    }
}
