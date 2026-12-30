using System.Security.Cryptography;
using System.Text;
using Noxyn.Api.Files;

namespace Noxyn.Api.Tests;

/// <summary>Skips, saying why, where Windows' PDF renderer or text reader cannot run.</summary>
public sealed class WindowsOcrFactAttribute : FactAttribute
{
    private static readonly Lazy<string?> Why = new(() => OperatingSystem.IsWindows()
        ? WindowsPdfReader.UnavailableAsync().GetAwaiter().GetResult()
        : "Windows' PDF renderer and text reader exist only on Windows.");

    public WindowsOcrFactAttribute() => Skip = Why.Value;
}

/// <summary>The one place the real script runs.</summary>
public sealed class WindowsPdfReaderTests : IDisposable
{
    private readonly string _dir = Directory.CreateTempSubdirectory("noxyn pdf ").FullName;

    public void Dispose() => Directory.Delete(_dir, recursive: true);

    private string Write(string name, byte[] bytes)
    {
        var path = Path.Combine(_dir, name);
        File.WriteAllBytes(path, bytes);
        return path;
    }

    private static byte[] Pdf(int pages, string trailerExtra = "")
    {
        var kids = string.Join(' ', Enumerable.Range(0, pages).Select(i => $"{4 + 2 * i} 0 R"));
        List<string> objects = ["<</Type/Catalog/Pages 2 0 R>>", $"<</Type/Pages/Count {pages}/Kids[{kids}]>>", "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
        for (var i = 0; i < pages; i++)
        {
            objects.Add($"<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Resources<</Font<</F1 3 0 R>>>>/Contents {5 + 2 * i} 0 R>>");
            var text = $"BT /F1 18 Tf 72 700 Td 30 TL (Minimizing a machine) Tj T* (This is page number {i + 1}) Tj ET";
            objects.Add($"<</Length {text.Length}>>stream\n{text}\nendstream");
        }

        var pdf = new StringBuilder("%PDF-1.4\n");
        var offsets = new List<int>();
        for (var i = 0; i < objects.Count; i++)
        {
            offsets.Add(pdf.Length);
            pdf.Append($"{i + 1} 0 obj{objects[i]}endobj\n");
        }

        var xref = pdf.Length;
        pdf.Append($"xref\n0 {objects.Count + 1}\n0000000000 65535 f \n");
        offsets.ForEach(o => pdf.Append($"{o:D10} 00000 n \n"));
        pdf.Append($"trailer<</Size {objects.Count + 1}/Root 1 0 R{trailerExtra}>>\nstartxref\n{xref}\n%%EOF");
        return Encoding.ASCII.GetBytes(pdf.ToString());
    }

    /// <summary>A PDF that needs a password: the standard 40-bit handler with a user password of "secret".</summary>
    private static byte[] Locked()
    {
        byte[] padding = Convert.FromHexString("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A");
        byte[] Pad(string password) => Encoding.ASCII.GetBytes(password).Concat(padding).Take(32).ToArray();
        static byte[] Rc4(byte[] key, byte[] data)
        {
            var s = Enumerable.Range(0, 256).Select(i => (byte)i).ToArray();
            for (int i = 0, j = 0; i < 256; i++)
            {
                j = (j + s[i] + key[i % key.Length]) & 255;
                (s[i], s[j]) = (s[j], s[i]);
            }

            var result = new byte[data.Length];
            for (int n = 0, i = 0, j = 0; n < data.Length; n++)
            {
                i = (i + 1) & 255;
                j = (j + s[i]) & 255;
                (s[i], s[j]) = (s[j], s[i]);
                result[n] = (byte)(data[n] ^ s[(s[i] + s[j]) & 255]);
            }

            return result;
        }

        var id = MD5.HashData("noxyn"u8);
        var owner = Rc4(MD5.HashData(Pad("owner"))[..5], Pad("secret"));
        var key = MD5.HashData([.. Pad("secret"), .. owner, .. BitConverter.GetBytes(-4), .. id])[..5];
        var user = Rc4(key, padding);
        var hexId = Convert.ToHexString(id);
        return Pdf(1, $"/Encrypt<</Filter/Standard/V 1/R 2/O<{Convert.ToHexString(owner)}>/U<{Convert.ToHexString(user)}>/P -4>>/ID[<{hexId}><{hexId}>]");
    }

    [WindowsOcrFact]
    public async Task Windows_counts_renders_and_reads_a_real_pdf_and_says_why_it_cannot_open_another()
    {
        var reader = new WindowsPdfReader();
        var pdf = Write("real file.pdf", Pdf(5));

        Assert.Equal(5, await reader.PageCountAsync(pdf, default));

        var png = Path.Combine(_dir, "page.png");
        await reader.RenderAsync(pdf, 2, 1400, png, default);
        Assert.Equal([0x89, 0x50, 0x4E, 0x47], (await File.ReadAllBytesAsync(png))[..4]);

        var pages = await reader.ReadAsync(pdf, 3, 4, default);
        Assert.Equal([3, 4], pages.Select(p => p.Page));
        var line = Assert.Single(pages[0].Lines, l => l.Text.Contains("page number", StringComparison.OrdinalIgnoreCase));
        Assert.Contains("3", line.Text);
        Assert.InRange(line.X, 0.05, 0.2);
        Assert.InRange(line.Y, 0.05, 0.25);
        Assert.InRange((double)pages[0].Height / pages[0].Width, 1.28, 1.31);

        var damaged = await Assert.ThrowsAsync<PdfException>(() => reader.PageCountAsync(Write("bad.pdf", "%PDF-1.4 nothing here"u8.ToArray()), default));
        Assert.Equal(PdfError.Damaged, damaged.Error);
        var locked = await Assert.ThrowsAsync<PdfException>(() => reader.PageCountAsync(Write("locked.pdf", Locked()), default));
        Assert.Equal(PdfError.Password, locked.Error);
        var slow = await Assert.ThrowsAsync<PdfException>(() => new WindowsPdfReader(TimeSpan.FromMilliseconds(1)).PageCountAsync(pdf, default));
        Assert.Equal(PdfError.Timeout, slow.Error);
    }
}
