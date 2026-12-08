using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace Noxyn.Api.Data;

public static class Utc
{
    /// <summary>Treats unspecified values as UTC and converts local values to UTC.</summary>
    public static DateTime Normalize(DateTime value) => value.Kind == DateTimeKind.Unspecified
        ? DateTime.SpecifyKind(value, DateTimeKind.Utc)
        : value.ToUniversalTime();
}

public class UtcDateTimeConverter() : ValueConverter<DateTime, DateTime>(
    v => Utc.Normalize(v),
    v => DateTime.SpecifyKind(v, DateTimeKind.Utc));

public class NullableUtcDateTimeConverter() : ValueConverter<DateTime?, DateTime?>(
    v => v.HasValue ? Utc.Normalize(v.Value) : v,
    v => v.HasValue ? DateTime.SpecifyKind(v.Value, DateTimeKind.Utc) : v);
