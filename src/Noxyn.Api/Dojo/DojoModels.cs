namespace Noxyn.Api.Dojo;

// Enum-like fields stay strings: they mirror the seed JSON and the spec (m7-dojo.md) one to one.

/// <summary>One catalog entry: an external challenge, lesson, writeup or setup step. Noxyn only links to it.</summary>
public class DojoItem
{
    public required string Id { get; set; }
    public required string Kind { get; set; }
    public required string Category { get; set; }
    public required string Platform { get; set; }
    public required string Title { get; set; }
    public required string Url { get; set; }
    public int Rung { get; set; }
    public int Difficulty { get; set; }
    public int EstMinutes { get; set; }
    public List<string> Requires { get; set; } = [];
    public required string Learn { get; set; }
    public List<string> Warnings { get; set; } = [];
    public string? WriteupUrl { get; set; }
    public string? ForItem { get; set; }
    public List<string> Pairs { get; set; } = [];
    public string Verified { get; set; } = "manual";
    public string CheckedAt { get; set; } = "";
    public string Source { get; set; } = "user";
}

/// <summary>A day's frozen recommendation set. Date is the Manila date, yyyy-MM-dd.</summary>
public class DojoDay
{
    public int Id { get; set; }
    public required string Date { get; set; }
    public required string Mode { get; set; }
    public required string Category { get; set; }
    public bool RerollUsed { get; set; }
    public DateTime CreatedAt { get; set; }
    public List<DojoDayItem> Items { get; set; } = [];
}

public class DojoDayItem
{
    public int Id { get; set; }
    public int DayId { get; set; }
    public required string ItemId { get; set; }
    public required string Slot { get; set; }
    public int Order { get; set; }
}

/// <summary>A reflection on one item. An item's state is its latest check-in.</summary>
public class DojoCheckIn
{
    public int Id { get; set; }
    public required string ItemId { get; set; }
    public required string Date { get; set; }
    public required string Status { get; set; }
    public string? Learned { get; set; }
    public string? Stuck { get; set; }
    public int? Minutes { get; set; }
    public int? NoteId { get; set; }
    public DateTime CreatedAt { get; set; }
}

/// <summary>Single row (Id = 1).</summary>
public class DojoSettings
{
    public int Id { get; set; } = 1;
    public int ChallengeCount { get; set; } = 2;

    /// <summary>Monday first, 7 entries: a category, "stego-osint" (Friday alternation), "weakest" or "review".</summary>
    public List<string> WeekdayMap { get; set; } = [.. DefaultWeekdayMap];

    /// <summary>Ticked "My setup" values, e.g. "linux", "account:portswigger".</summary>
    public List<string> Setup { get; set; } = [];

    public static readonly string[] DefaultWeekdayMap = ["web", "forensics", "pwn", "reversing", "stego-osint", "weakest", "review"];
}

public class DojoDeadLink
{
    public int Id { get; set; }
    public required string ItemId { get; set; }
    public DateTime ReportedAt { get; set; }
}

/// <summary>A certification, course or competition on the Career tab.</summary>
public class CareerItem
{
    public required string Id { get; set; }
    public required string Kind { get; set; }
    public required string Track { get; set; }
    public required string Provider { get; set; }
    public required string Title { get; set; }
    public required string Url { get; set; }
    public required string Level { get; set; }
    public required string Cost { get; set; }
    public string? CostNote { get; set; }
    public required string Credential { get; set; }
    public required string Why { get; set; }
    public List<string> Dojo { get; set; } = [];
    public string Verified { get; set; } = "manual";
    public string CheckedAt { get; set; } = "";
    public string Source { get; set; } = "user";
}

public class CareerProgress
{
    public required string ItemId { get; set; }
    public required string Status { get; set; }
    public string? StartedOn { get; set; }
    public string? EarnedOn { get; set; }
    public string? CredentialUrl { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public static class DojoVocab
{
    public static readonly string[] Kinds = ["challenge", "lesson", "writeup", "setup"];
    public static readonly string[] Categories = ["web", "forensics", "pwn", "reversing", "stego", "osint"];
    public static readonly string[] FocusCategories = ["web", "forensics", "pwn", "reversing"];
    public static readonly string[] Warnings = ["live-malware", "untrusted-binary", "large-download"];
    public static readonly string[] Modes = ["solve", "learn", "light"];
    public static readonly string[] Statuses = ["solved", "attempted", "skipped"];
    public static readonly string[] CareerKinds = ["cert", "course", "competition"];
    public static readonly string[] Tracks = ["offensive", "defensive", "networking", "ai"];
    public static readonly string[] Levels = ["starter", "intermediate", "advanced"];
    public static readonly string[] Costs = ["free", "free-coursera", "paid"];
    public static readonly string[] Credentials = ["exam", "badge", "certificate", "none"];
    public static readonly string[] CareerStatuses = ["planned", "in-progress", "earned"];
}
