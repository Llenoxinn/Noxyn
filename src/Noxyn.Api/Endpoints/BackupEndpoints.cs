using Noxyn.Api.Data;

namespace Noxyn.Api.Endpoints;

public static class BackupEndpoints
{
    public static void MapBackupEndpoints(this IEndpointRouteBuilder app)
        => app.MapGet("/api/backups/latest", (NoxynPaths paths, DatabaseBackup backup)
            => Results.Ok(new { folder = paths.BackupDir, lastBackupAt = backup.LatestAt() }));
}
