using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Classroom;
using Noxyn.Api.Data;
using Noxyn.Api.Domain;
using Noxyn.Api.Endpoints;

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
    await TaskEndpoints.PurgeDeletedAsync(db, app.Services.GetRequiredService<TimeProvider>().GetUtcNow().UtcDateTime);
}

app.UseJsonFieldErrors();

app.MapCourseEndpoints();
app.MapTaskEndpoints();
app.MapScheduleEndpoints();
app.MapNoteEndpoints();
app.MapClassroomEndpoints();
app.MapExportEndpoints();

app.Run();

public partial class Program;
