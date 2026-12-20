using Microsoft.Extensions.Configuration;
using Noxyn.Api.Data;

namespace Noxyn.Api.Tests;

public class NoxynPathsTests
{
    private static NoxynPaths Paths(params (string Key, string Value)[] settings)
        => new(new ConfigurationBuilder().AddInMemoryCollection(settings.Select(s => new KeyValuePair<string, string?>(s.Key, s.Value))).Build());

    [Fact]
    public void Defaults_to_a_Noxyn_folder_in_local_app_data()
    {
        var local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        var paths = Paths();

        Assert.Equal(Path.Combine(local, "Noxyn"), paths.DataDir);
        Assert.Equal(Path.Combine(local, "Noxyn", "backups"), paths.BackupDir);
        Assert.Equal($"Data Source={Path.Combine(local, "Noxyn", "noxyn.db")}", paths.ConnectionString);
    }

    [Fact]
    public void Data_dir_setting_moves_the_database_and_backups()
    {
        var paths = Paths(("Noxyn:DataDir", @"D:\elsewhere"));

        Assert.Equal(Path.Combine(@"D:\elsewhere", "backups"), paths.BackupDir);
        Assert.Equal($"Data Source={Path.Combine(@"D:\elsewhere", "noxyn.db")}", paths.ConnectionString);
    }

    [Fact]
    public void Connection_string_setting_wins_over_the_data_dir()
    {
        var paths = Paths(("Noxyn:DataDir", @"D:\elsewhere"), ("ConnectionStrings:Noxyn", "Data Source=custom.db"));

        Assert.Equal("Data Source=custom.db", paths.ConnectionString);
    }
}
