using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Classroom;
using Noxyn.Api.Data;
using Noxyn.Api.Dojo;
using Noxyn.Api.Dojo.Endpoints;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;
using Noxyn.Api.Review;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(o =>
{
    // First match wins, so the exact-name course type converter goes before the camelCase enum converter.
    o.SerializerOptions.Converters.Add(new CourseTypeConverter());
    o.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
});

builder.Services.Configure<RouteHandlerOptions>(o => o.ThrowOnBadRequest = true);

builder.Services.AddDbContext<NoxynDbContext>(o =>
    o.UseSqlite(builder.Configuration.GetConnectionString("Noxyn") ?? "Data Source=noxyn.db"));

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IClassroomSource, SampleClassroomSource>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<NoxynDbContext>();
    db.Database.Migrate();
    var now = app.Services.GetRequiredService<TimeProvider>().GetUtcNow().UtcDateTime;
    await TaskEndpoints.PurgeDeletedAsync(db, now);
    await CardSync.SyncAllAsync(db, now);
    await DojoCatalog.SeedAsync(db);
}

app.UseJsonFieldErrors();

app.MapCourseEndpoints();
app.MapTaskEndpoints();
app.MapScheduleEndpoints();
app.MapNoteEndpoints();
app.MapReviewEndpoints();
app.MapFocusEndpoints();
app.MapClassroomEndpoints();
app.MapExportEndpoints();
app.MapTheoryEndpoints();
app.MapDojoEndpoints();

app.Run();

public partial class Program;
