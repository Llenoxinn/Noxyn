using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Noxyn.Api.Data;

namespace Noxyn.Api.Dojo;

/// <summary>Reads the seed JSON shipped next to the assembly and upserts it by id (P5 style).</summary>
public static class DojoCatalog
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static List<DojoItem> LoadItems() => LoadAll<DojoItem>("Catalog");

    public static List<CareerItem> LoadCareer() => LoadAll<CareerItem>("Career");

    /// <summary>Reads every JSON file in Dojo/&lt;folder&gt; next to the assembly, in file-name order.</summary>
    private static List<T> LoadAll<T>(string folder)
    {
        var dir = Path.Combine(AppContext.BaseDirectory, "Dojo", folder);
        return [.. Directory.GetFiles(dir, "*.json").Order().SelectMany(f => JsonSerializer.Deserialize<List<T>>(File.ReadAllText(f), Json)!)];
    }

    /// <summary>Inserts new seed items and refreshes existing seed items. User items and progress are never touched; seed items missing from the files stay.</summary>
    public static async Task SeedAsync(NoxynDbContext db)
    {
        await Upsert(db.DojoItems, LoadItems(), i => i.Id, i => i.Source, (to, from) => db.Entry(to).CurrentValues.SetValues(from));
        await Upsert(db.CareerItems, LoadCareer(), i => i.Id, i => i.Source, (to, from) => db.Entry(to).CurrentValues.SetValues(from));
        if (!await db.DojoSettings.AnyAsync())
        {
            db.DojoSettings.Add(new DojoSettings());
        }
        await db.SaveChangesAsync();
    }

    private static async Task Upsert<T>(DbSet<T> set, List<T> seed, Func<T, string> id, Func<T, string> source, Action<T, T> copy) where T : class
    {
        var existing = (await set.ToListAsync()).ToDictionary(id);
        foreach (var item in seed)
        {
            if (!existing.TryGetValue(id(item), out var row))
            {
                set.Add(item);
            }
            else if (source(row) == "seed")
            {
                copy(row, item);
            }
        }
    }
}
