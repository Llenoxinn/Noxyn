using System.Net.Http.Json;
using System.Text.Json;

namespace Noxyn.Api.Tests;

public class BackupInfoTests
{
    [Fact]
    public async Task Latest_backup_is_null_without_backups_and_then_the_newest_write_time()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        var folder = Path.Combine(factory.DataDir, "backups");
        if (Directory.Exists(folder))
        {
            Directory.Delete(folder, recursive: true);
        }

        var none = await client.GetFromJsonAsync<JsonElement>("/api/backups/latest");
        Assert.Equal(folder, none.GetProperty("folder").GetString());
        Assert.Equal(JsonValueKind.Null, none.GetProperty("lastBackupAt").ValueKind);
        Assert.False(Directory.Exists(folder)); // reading writes nothing

        Directory.CreateDirectory(folder);
        void Make(string name, DateTime writtenUtc)
        {
            var file = Path.Combine(folder, name);
            File.WriteAllText(file, "x");
            File.SetLastWriteTimeUtc(file, writtenUtc);
        }

        // The write time counts, not the date in the name; other files are ignored.
        Make("noxyn-2026-03-02.db", new DateTime(2026, 3, 1, 1, 0, 0, DateTimeKind.Utc));
        Make("noxyn-2026-03-01-before-restore-101500000.db", new DateTime(2026, 3, 1, 2, 15, 0, DateTimeKind.Utc));
        Make("noxyn-2026-03-03.db.tmp", new DateTime(2026, 3, 3, 0, 0, 0, DateTimeKind.Utc));
        Make("other.db", new DateTime(2026, 3, 4, 0, 0, 0, DateTimeKind.Utc));

        var latest = await client.GetFromJsonAsync<JsonElement>("/api/backups/latest");
        Assert.Equal("2026-03-01T02:15:00Z", latest.GetProperty("lastBackupAt").GetString());
    }
}
