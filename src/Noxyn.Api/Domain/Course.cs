using System.Text.Json;
using System.Text.Json.Serialization;

namespace Noxyn.Api.Domain;

public enum CourseType
{
    GE,
    Major,
    PE,
    Practice,
}

/// <summary>
/// One of the 7 fixed courses, or the DOJO practice area. The course code is the key everywhere.
/// Only <see cref="Mark"/> and <see cref="Color"/> can be changed; the rest is seeded (P8).
/// </summary>
public class Course
{
    public required string Code { get; set; }
    public required string Title { get; set; }
    public CourseType Type { get; set; }
    public int Units { get; set; }
    public bool Credited { get; set; } = true;

    /// <summary>The owner's choice of pixel mark (a CourseEndpoints.Marks id); null means the course's own.</summary>
    public string? Mark { get; set; }

    /// <summary>The owner's choice of colour, "#rrggbb"; null means the course's own.</summary>
    public string? Color { get; set; }
}

/// <summary>Serializes as "GE" | "Major" | "PE" | "Practice" (exact names), unlike the camelCase enums elsewhere.</summary>
public class CourseTypeConverter : JsonConverter<CourseType>
{
    public override CourseType Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
        => Enum.Parse<CourseType>(reader.GetString()!);

    public override void Write(Utf8JsonWriter writer, CourseType value, JsonSerializerOptions options)
        => writer.WriteStringValue(value.ToString());
}
