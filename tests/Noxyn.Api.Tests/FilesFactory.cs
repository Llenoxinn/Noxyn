using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Noxyn.Api.Files;

namespace Noxyn.Api.Tests;

/// <summary>Stands in for Windows' PDF renderer and text reader. A file holding "BROKEN" or "LOCKED" behaves so.</summary>
public sealed class FakePdfReader : IPdfReader
{
    public int Renders { get; private set; }
    public List<string> Paths { get; } = [];
    public List<PageText> Pages { get; set; } = [];

    private void Check(string path)
    {
        Paths.Add(path);
        var text = File.ReadAllText(path);
        if (text.Contains("BROKEN")) throw new PdfException(PdfError.Damaged);
        if (text.Contains("LOCKED")) throw new PdfException(PdfError.Password);
    }

    public Task<int> PageCountAsync(string pdf, CancellationToken ct)
    {
        Check(pdf);
        return Task.FromResult(3);
    }

    public Task RenderAsync(string pdf, int page, int width, string png, CancellationToken ct)
    {
        Check(pdf);
        Renders++;
        File.WriteAllBytes(png, [0x89, 0x50, 0x4E, 0x47, (byte)page]);
        return Task.CompletedTask;
    }

    public Task<List<PageText>> ReadAsync(string pdf, int firstPage, int lastPage, CancellationToken ct)
    {
        Check(pdf);
        return Task.FromResult(Pages.Where(p => p.Page >= firstPage && p.Page <= lastPage).ToList());
    }
}

public sealed class FakeOpener : IFileOpener
{
    public List<string> Opened { get; } = [];
    public void Open(string path) => Opened.Add(path);
}

public sealed class FilesFactory : ApiFactory
{
    public FakePdfReader Reader { get; } = new();
    public FakeOpener Opener { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("Noxyn:MaxFileBytes", "4096");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IPdfReader>();
            services.AddSingleton<IPdfReader>(Reader);
            services.RemoveAll<IFileOpener>();
            services.AddSingleton<IFileOpener>(Opener);
        });
    }
}
