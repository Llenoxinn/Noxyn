namespace Noxyn.Api.Data;

/// <summary>
/// Where Noxyn keeps its files. Everything lives in one data folder outside the repo, so deleting or moving a
/// checkout never loses the database. Defaults to %LOCALAPPDATA%\Noxyn; set Noxyn:DataDir to move it.
/// </summary>
public sealed class NoxynPaths(IConfiguration config)
{
    public string DataDir => config["Noxyn:DataDir"] is { Length: > 0 } dir
        ? dir
        : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Noxyn");

    public string BackupDir => Path.Combine(DataDir, "backups");

    /// <summary>ConnectionStrings:Noxyn wins when it is set; otherwise noxyn.db in the data folder.</summary>
    public string ConnectionString => config.GetConnectionString("Noxyn") ?? $"Data Source={Path.Combine(DataDir, "noxyn.db")}";
}
