using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Data;

public class NoxynDbContext(DbContextOptions<NoxynDbContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();

    protected override void ConfigureConventions(ModelConfigurationBuilder configurationBuilder)
    {
        // SQLite drops DateTime.Kind, so force UTC on the way in and on the way out.
        configurationBuilder.Properties<DateTime>().HaveConversion<UtcDateTimeConverter>();
        configurationBuilder.Properties<DateTime?>().HaveConversion<NullableUtcDateTimeConverter>();
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Course>(e =>
        {
            e.HasKey(c => c.Code);
            e.Property(c => c.Type).HasConversion<string>();
            e.HasData(CourseSeed.All);
        });

        modelBuilder.Entity<TaskItem>(e =>
        {
            e.Property(t => t.Type).HasConversion<string>();
            e.Property(t => t.Priority).HasConversion<string>();
            e.HasOne<Course>().WithMany().HasForeignKey(t => t.CourseCode).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(t => t.DueAt);
        });
    }
}
