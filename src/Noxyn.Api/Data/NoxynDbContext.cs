using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Domain;

namespace Noxyn.Api.Data;

public class NoxynDbContext(DbContextOptions<NoxynDbContext> options) : DbContext(options)
{
    public DbSet<Course> Courses => Set<Course>();
    public DbSet<TaskItem> Tasks => Set<TaskItem>();
    public DbSet<ScheduleSlot> ScheduleSlots => Set<ScheduleSlot>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<ReviewCard> ReviewCards => Set<ReviewCard>();
    public DbSet<FocusSession> FocusSessions => Set<FocusSession>();
    public DbSet<Semester> Semesters => Set<Semester>();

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
            e.HasIndex(t => t.SeriesId);
            e.HasQueryFilter(t => t.DeletedAt == null); // hides deleted tasks from every query
        });

        modelBuilder.Entity<ScheduleSlot>(e =>
        {
            e.Property(s => s.Kind).HasConversion<string>();
            e.HasOne<Course>().WithMany().HasForeignKey(s => s.CourseCode).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Note>(e =>
        {
            e.HasOne<Course>().WithMany().HasForeignKey(n => n.CourseCode).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(n => n.UpdatedAt);
        });

        modelBuilder.Entity<ReviewCard>(e =>
        {
            e.HasKey(c => c.CardKey);
            e.HasOne<Note>().WithMany().HasForeignKey(c => c.NoteId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(c => c.DueAt);
            e.HasIndex(c => c.NoteId);
        });

        modelBuilder.Entity<Semester>(e => e.Property(s => s.Id).ValueGeneratedNever());

        modelBuilder.Entity<FocusSession>(e =>
        {
            e.HasOne<Course>().WithMany().HasForeignKey(f => f.CourseCode).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<TaskItem>().WithMany().HasForeignKey(f => f.TaskId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(f => f.StartedAt);
        });
    }
}
