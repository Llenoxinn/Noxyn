using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Dojo;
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
    public DbSet<TaskImport> TaskImports => Set<TaskImport>();
    public DbSet<Absence> Absences => Set<Absence>();
    public DbSet<AbsenceLimit> AbsenceLimits => Set<AbsenceLimit>();
    public DbSet<CourseLink> CourseLinks => Set<CourseLink>();
    public DbSet<ExamNote> ExamNotes => Set<ExamNote>();
    public DbSet<DojoItem> DojoItems => Set<DojoItem>();
    public DbSet<DojoDay> DojoDays => Set<DojoDay>();
    public DbSet<DojoDayItem> DojoDayItems => Set<DojoDayItem>();
    public DbSet<DojoCheckIn> DojoCheckIns => Set<DojoCheckIn>();
    public DbSet<DojoSettings> DojoSettings => Set<DojoSettings>();
    public DbSet<DojoDeadLink> DojoDeadLinks => Set<DojoDeadLink>();
    public DbSet<CareerItem> CareerItems => Set<CareerItem>();
    public DbSet<CareerProgress> CareerProgress => Set<CareerProgress>();
    public DbSet<StoredFile> Files => Set<StoredFile>();
    public DbSet<FileHighlight> Highlights => Set<FileHighlight>();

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
            e.Property(c => c.Kind).HasDefaultValue("card");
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

        modelBuilder.Entity<TaskImport>(e =>
        {
            e.HasIndex(i => new { i.Source, i.ExternalId }).IsUnique(); // importing again finds the row, never adds one (P5)
            e.HasOne<TaskItem>().WithMany().HasForeignKey(i => i.TaskId).OnDelete(DeleteBehavior.SetNull);
        });

        modelBuilder.Entity<Absence>(e => e.HasOne<Course>().WithMany().HasForeignKey(a => a.CourseCode).OnDelete(DeleteBehavior.Restrict));

        modelBuilder.Entity<AbsenceLimit>(e =>
        {
            e.HasKey(l => l.CourseCode);
            e.HasOne<Course>().WithMany().HasForeignKey(l => l.CourseCode).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<CourseLink>(e =>
        {
            e.Property(l => l.Kind).HasConversion<string>();
            e.HasOne<Course>().WithMany().HasForeignKey(l => l.CourseCode).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<ExamNote>(e =>
        {
            e.HasKey(x => new { x.TaskId, x.NoteId });
            e.HasOne<TaskItem>().WithMany().HasForeignKey(x => x.TaskId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne<Note>().WithMany().HasForeignKey(x => x.NoteId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DojoItem>(e => e.HasIndex(i => new { i.Category, i.Kind, i.Rung }));

        modelBuilder.Entity<DojoDay>(e =>
        {
            e.HasIndex(d => d.Date).IsUnique();
            e.HasMany(d => d.Items).WithOne().HasForeignKey(i => i.DayId).OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<DojoDayItem>(e => e.HasOne<DojoItem>().WithMany().HasForeignKey(i => i.ItemId).OnDelete(DeleteBehavior.Restrict));

        modelBuilder.Entity<DojoCheckIn>(e =>
        {
            e.HasOne<DojoItem>().WithMany().HasForeignKey(c => c.ItemId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne<Note>().WithMany().HasForeignKey(c => c.NoteId).OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(c => new { c.ItemId, c.CreatedAt });
            e.HasIndex(c => c.Date);
        });

        modelBuilder.Entity<DojoSettings>(e => e.Property(s => s.Id).ValueGeneratedNever());

        modelBuilder.Entity<DojoDeadLink>(e => e.HasOne<DojoItem>().WithMany().HasForeignKey(d => d.ItemId).OnDelete(DeleteBehavior.Cascade));

        modelBuilder.Entity<CareerProgress>(e =>
        {
            e.HasKey(p => p.ItemId);
            e.HasOne<CareerItem>().WithMany().HasForeignKey(p => p.ItemId).OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<StoredFile>(e =>
        {
            e.ToTable("Files");
            e.HasOne<Course>().WithMany().HasForeignKey(f => f.CourseCode).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(f => f.StoredName).IsUnique();
        });

        modelBuilder.Entity<FileHighlight>(e =>
        {
            e.ToTable("Highlights");
            e.HasOne<StoredFile>().WithMany().HasForeignKey(h => h.FileId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}
