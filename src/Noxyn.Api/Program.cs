using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.FileProviders;
using Noxyn.Api.Classroom;
using Noxyn.Api.Data;
using Noxyn.Api.Dojo;
using Noxyn.Api.Dojo.Endpoints;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;
using Noxyn.Api.Files;
using Noxyn.Api.Review;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(o =>
{
    // First match wins, so the exact-name course type converter goes before the camelCase enum converter.
    o.SerializerOptions.Converters.Add(new CourseTypeConverter());
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
});

builder.Services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);

builder.Services.AddSingleton<NoxynPaths>();
builder.Services.AddSingleton<DatabaseBackup>();
builder.Services.AddDbContext<NoxynDbContext>((sp, o) => o.UseSqlite(sp.GetRequiredService<NoxynPaths>().ConnectionString));

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IClassroomSource, SampleClassroomSource>();
builder.Services.AddSingleton<FileStore>();
builder.Services.AddSingleton<PageService>();
builder.Services.AddSingleton<IPdfReader>(_ => new WindowsPdfReader());
builder.Services.AddSingleton<IFileOpener, ShellFileOpener>();

var app = builder.Build();

// Every start, in any environment: make the day's backup, bring the schema up to date, purge old deleted tasks
// and resync review cards.
{
    Directory.CreateDirectory(app.Services.GetRequiredService<NoxynPaths>().DataDir);
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();

    // Before migrating, so a schema upgrade that goes wrong can be rolled back. A brand-new database has nothing to keep.
    if (db.Database.GetAppliedMigrations().Any())
    {
        try
        {
            app.Services.GetRequiredService<DatabaseBackup>().RunDaily((SqliteConnection)db.Database.GetDbConnection());
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or SqliteException)
        {
            // A failed backup should not stop the app from opening; the next start tries again.
            app.Logger.LogWarning(ex, "Daily database backup failed.");
        }
    }

    db.Database.Migrate();
    var now = app.Services.GetRequiredService<TimeProvider>().GetUtcNow().UtcDateTime;
    await TaskEndpoints.PurgeDeletedAsync(db, now);
    await CardSync.SyncAllAsync(db, now);
    await DojoCatalog.SeedAsync(db);
    app.Services.GetRequiredService<FileStore>().PurgeTrash(now);
}

app.UseLocalGuard();
app.UseJsonFieldErrors();

app.MapCourseEndpoints();
app.MapTaskEndpoints();
app.MapScheduleEndpoints();
app.MapNoteEndpoints();
app.MapReviewEndpoints();
app.MapFocusEndpoints();
app.MapClassroomEndpoints();
app.MapExportEndpoints();
app.MapRestoreEndpoints();
app.MapBackupEndpoints();
app.MapSemesterEndpoints();
app.MapImportEndpoints();
app.MapAbsenceEndpoints();
app.MapCourseLinkEndpoints();
app.MapExamEndpoints();
app.MapWeeklyEndpoints();
app.MapTheoryEndpoints();
app.MapDojoEndpoints();
app.MapFileEndpoints();

// One-command start (start.ps1) points Noxyn:WebDist at the built UI, so the API serves the app on the same port.
// Any path that is not a file and not /api gets index.html, so reloading a deep link such as /notes/3 works.
if (app.Configuration["Noxyn:WebDist"] is { Length: > 0 } webDist && Directory.Exists(webDist))
{
    var files = new PhysicalFileProvider(Path.GetFullPath(webDist));
    app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
    app.UseStaticFiles(new StaticFileOptions { FileProvider = files });
    app.MapFallback("/api/{**rest}", () => Results.NotFound());
    app.MapFallbackToFile("index.html", new StaticFileOptions { FileProvider = files });
}

app.Run();

public partial class Program;
