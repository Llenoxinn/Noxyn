using System.Globalization;
using System.Text;

namespace Noxyn.Api.Import;

/// <summary>One VEVENT, ready to become a task. DueAt is UTC, to the minute.</summary>
public sealed record IcsEvent(string Id, string Title, string? Details, DateTime DueAt, bool AllDay, bool Repeats, string Categories);

public sealed record IcsFile(List<IcsEvent> Events, List<string> Skipped);

/// <summary>
/// A small reader for iCalendar (.ics, RFC 5545) files: only events, and only the fields a task needs.
/// It reads text the owner picked; it never fetches anything (P1).
/// </summary>
public static class IcsReader
{
    private const int MaxTitle = 200;
    private const int MaxDetails = 5_000;
    private const int MaxId = 500;

    /// <summary>Returns null when the text is not a calendar file. Events that cannot be used are explained in Skipped.</summary>
    public static IcsFile? Parse(string text)
    {
        // Long lines are folded: a line break followed by a space or tab continues the line before it.
        var lines = text.TrimStart('\uFEFF').Replace("\r\n", "\n").Replace('\r', '\n').Replace("\n ", "").Replace("\n\t", "").Split('\n');
        if (!lines.Any(l => l.Trim().Equals("BEGIN:VCALENDAR", StringComparison.OrdinalIgnoreCase)))
        {
            return null;
        }

        var events = new Dictionary<string, IcsEvent>(StringComparer.Ordinal);
        var skipped = new List<string>();
        Dictionary<string, Property>? current = null;
        var nested = 0; // inside a VALARM, whose DESCRIPTION is not the event's
        foreach (var line in lines)
        {
            if (Property.Parse(line) is not { } p)
            {
                continue;
            }

            var isEvent = p.Value.Trim().Equals("VEVENT", StringComparison.OrdinalIgnoreCase);
            switch (p.Name)
            {
                case "BEGIN" when current is null && isEvent:
                    current = [];
                    nested = 0;
                    break;
                case "BEGIN" when current is not null:
                    nested++;
                    break;
                case "END" when current is not null && nested > 0:
                    nested--;
                    break;
                case "END" when current is not null && isEvent:
                    Add(current, events, skipped);
                    current = null;
                    break;
                default:
                    if (current is not null && nested == 0)
                    {
                        current.TryAdd(p.Name, p);
                    }

                    break;
            }
        }

        return new IcsFile([.. events.Values.OrderBy(e => e.DueAt).ThenBy(e => e.Id, StringComparer.Ordinal)], skipped);
    }

    private static void Add(Dictionary<string, Property> fields, Dictionary<string, IcsEvent> events, List<string> skipped)
    {
        string? Text(string name) => fields.TryGetValue(name, out var p) ? Unescape(p.Value).Trim() : null;

        var title = Text("SUMMARY") is { Length: > 0 } s ? Cut(s, MaxTitle) : "(untitled)";
        if (Text("UID") is not { Length: > 0 } uid)
        {
            skipped.Add($"\"{title}\" has no UID, so a second import could not recognize it.");
            return;
        }

        if (string.Equals(Text("STATUS"), "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            skipped.Add($"\"{title}\" is cancelled.");
            return;
        }

        if (!fields.TryGetValue("DTSTART", out var start) || ReadDate(start) is not { } when)
        {
            skipped.Add($"\"{title}\" has no date Noxyn can read.");
            return;
        }

        // A changed occurrence of a repeating event shares its UID, so the occurrence is part of the id.
        var id = Text("RECURRENCE-ID") is { Length: > 0 } occurrence ? $"{uid}/{occurrence}" : uid;
        if (id.Length > MaxId)
        {
            skipped.Add($"\"{title}\" has an id that is too long.");
            return;
        }

        var details = Text("DESCRIPTION") is { Length: > 0 } d ? Cut(d, MaxDetails) : null;
        events[id] = new IcsEvent(id, title, details, when.Utc, when.AllDay, fields.ContainsKey("RRULE") || fields.ContainsKey("RDATE"), Text("CATEGORIES") ?? "");
    }

    /// <summary>
    /// "Z" times are UTC, TZID times use that zone, and times without a zone are read as Manila. A date without a time is due
    /// at 23:59 Manila. Seconds are dropped because the task form has none; keeping them would look like an owner's edit.
    /// </summary>
    private static (DateTime Utc, bool AllDay)? ReadDate(Property p)
    {
        var value = p.Value.Trim();
        if (value.Length < 4 || !int.TryParse(value[..4], NumberStyles.None, CultureInfo.InvariantCulture, out var year) || year is < 1900 or > 2200)
        {
            return null; // not a real deadline, and the first and last years cannot be converted between zones
        }

        if (DateTime.TryParseExact(value, "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var day))
        {
            return (Manila(day.AddHours(23).AddMinutes(59)), true);
        }

        var utc = value.EndsWith('Z');
        if (!DateTime.TryParseExact(utc ? value[..^1] : value, "yyyyMMdd'T'HHmmss", CultureInfo.InvariantCulture, DateTimeStyles.None, out var time))
        {
            return null;
        }

        time = time.AddSeconds(-time.Second);
        if (utc)
        {
            return (DateTime.SpecifyKind(time, DateTimeKind.Utc), false);
        }

        if (!p.Params.TryGetValue("TZID", out var zoneId))
        {
            return (Manila(time), false);
        }

        return TimeZoneInfo.TryFindSystemTimeZoneById(zoneId, out var zone) && !zone.IsInvalidTime(time)
            ? (TimeZoneInfo.ConvertTimeToUtc(time, zone), false)
            : null;
    }

    private static DateTime Manila(DateTime wall) => new DateTimeOffset(wall, TimeSpan.FromHours(8)).UtcDateTime;

    /// <summary>Cuts to a length without leaving half of an emoji (a surrogate pair) at the end.</summary>
    private static string Cut(string value, int max)
        => value.Length <= max ? value : value[..(char.IsHighSurrogate(value[max - 1]) ? max - 1 : max)].TrimEnd();

    private static string Unescape(string value)
    {
        var text = new StringBuilder(value.Length);
        for (var i = 0; i < value.Length; i++)
        {
            if (value[i] == '\\' && i + 1 < value.Length)
            {
                i++;
                text.Append(value[i] is 'n' or 'N' ? '\n' : value[i]);
            }
            else
            {
                text.Append(value[i]);
            }
        }

        return text.ToString();
    }

    /// <summary>A content line: NAME;PARAM=value;PARAM="quoted: value":VALUE.</summary>
    private sealed record Property(string Name, Dictionary<string, string> Params, string Value)
    {
        public static Property? Parse(string line)
        {
            var parts = new List<string>();
            var quoted = false;
            var from = 0;
            for (var i = 0; i < line.Length; i++)
            {
                if (line[i] == '"')
                {
                    quoted = !quoted;
                }
                else if (!quoted && line[i] is (';' or ':'))
                {
                    parts.Add(line[from..i]);
                    from = i + 1;
                    if (line[i] == ':')
                    {
                        var parameters = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                        foreach (var pair in parts.Skip(1).Select(p => p.Split('=', 2)).Where(p => p.Length == 2))
                        {
                            parameters[pair[0]] = pair[1].Trim('"');
                        }

                        return new Property(parts[0].Trim().ToUpperInvariant(), parameters, line[from..]);
                    }
                }
            }

            return null;
        }
    }
}
