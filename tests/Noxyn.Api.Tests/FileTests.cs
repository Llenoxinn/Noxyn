using System.IO.Compression;
using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Noxyn.Api.Data;
using Noxyn.Api.Files;

namespace Noxyn.Api.Tests;

public sealed class FileTests : IDisposable
{
    private readonly FilesFactory _factory = new();
    private readonly HttpClient _client;

    public FileTests() => _client = _factory.CreateClient();

    public void Dispose() => _factory.Dispose();

    private static byte[] Pdf(string extra = "") => Encoding.ASCII.GetBytes("%PDF-1.4\n" + extra);

    private static byte[] Zip(string entry)
    {
        var bytes = new MemoryStream();
        using (var zip = new ZipArchive(bytes, ZipArchiveMode.Create, leaveOpen: true))
        {
            zip.CreateEntry(entry);
        }

        return bytes.ToArray();
    }

    private static readonly byte[] Ole = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0];

    private static ByteArrayContent Body(byte[] bytes, string type = "application/octet-stream")
    {
        var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new MediaTypeHeaderValue(type);
        return content;
    }

    private Task<HttpResponseMessage> UploadAsync(string name, byte[] bytes, string course = "CMSC 141", string more = "")
        => _client.PostAsync($"/api/files?courseCode={Uri.EscapeDataString(course)}&name={Uri.EscapeDataString(name)}{more}", Body(bytes));

    private async Task<int> AddAsync(string name = "Module 7.pdf", byte[]? bytes = null, string more = "")
    {
        var response = await UploadAsync(name, bytes ?? Pdf(), more: more);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.JsonAsync()).GetProperty("id").GetInt32();
    }

    private string FilesDir => Path.Combine(_factory.DataDir, "files");

    private string[] Copies() => Directory.Exists(FilesDir) ? Directory.GetFiles(FilesDir) : [];

    private async Task<JsonElement> ListAsync() => await _client.GetFromJsonAsync<JsonElement>("/api/files");

    [Fact]
    public async Task An_upload_is_stored_under_a_server_made_name_and_listed_without_it()
    {
        var response = await UploadAsync(@"..\..\evil & calc.exe\Module 7.PDF", Pdf(), more: "&week=7&syllabus=true");

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var copy = Assert.Single(Copies());
        Assert.Matches("^[0-9a-f]{32}\\.pdf$", Path.GetFileName(copy));
        var row = Assert.Single((await ListAsync()).EnumerateArray());
        Assert.Equal("Module 7", row.GetProperty("name").GetString());
        Assert.Equal("pdf", row.GetProperty("kind").GetString());
        Assert.Equal(7, row.GetProperty("week").GetInt32());
        Assert.True(row.GetProperty("isSyllabus").GetBoolean());
        Assert.Equal(3, row.GetProperty("pageCount").GetInt32());
        Assert.Equal(0, row.GetProperty("currentPage").GetInt32());
        Assert.False(row.GetProperty("missing").GetBoolean());
        Assert.False(row.TryGetProperty("storedName", out _));
    }

    [Theory]
    [InlineData("run.exe")]
    [InlineData("notes.pdf.bat")]
    [InlineData("macro.docm")]
    [InlineData("noextension")]
    public async Task Other_kinds_are_refused(string name)
    {
        var response = await UploadAsync(name, Pdf());

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(Copies());
    }

    [Theory]
    [InlineData("a.pdf")]
    [InlineData("a.doc")]
    [InlineData("a.pptx")]
    public async Task Content_that_does_not_match_the_kind_is_refused_and_leaves_nothing(string name)
    {
        var response = await UploadAsync(name, Encoding.ASCII.GetBytes("MZ this is a program"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Empty(Copies());
        Assert.Equal(0, (await ListAsync()).GetArrayLength());
    }

    [Fact]
    public async Task Office_files_are_checked_by_what_is_inside()
    {
        Assert.Equal(HttpStatusCode.Created, (await UploadAsync("a.pptx", Zip("ppt/presentation.xml"))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await UploadAsync("b.docx", Zip("word/document.xml"))).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await UploadAsync("c.ppt", Ole)).StatusCode);
        Assert.Equal(HttpStatusCode.Created, (await UploadAsync("d.doc", Ole)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await UploadAsync("e.pptx", Zip("evil.exe"))).StatusCode);
        Assert.Equal(4, Copies().Length);
    }

    [Fact]
    public async Task A_file_over_the_limit_is_refused_and_leaves_nothing()
    {
        var response = await UploadAsync("big.pdf", Pdf(new string('x', 5000)));

        Assert.Equal(HttpStatusCode.RequestEntityTooLarge, response.StatusCode);
        Assert.Empty(Copies());
    }

    [Theory]
    [InlineData("damaged BROKEN", "damaged")]
    [InlineData("secret LOCKED", "password")]
    public async Task A_pdf_Windows_cannot_open_is_refused_with_the_reason(string body, string word)
    {
        var response = await UploadAsync("x.pdf", Pdf(body));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Contains(word, await response.Content.ReadAsStringAsync());
        Assert.Empty(Copies());
    }

    [Fact]
    public async Task An_unknown_course_or_week_is_refused()
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await UploadAsync("a.pdf", Pdf(), "CMSC 999")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await UploadAsync("a.pdf", Pdf(), more: "&week=99")).StatusCode);
        Assert.Empty(Copies());
    }

    [Theory]
    [InlineData("Sec-Fetch-Site", "cross-site")]
    [InlineData("Sec-Fetch-Site", "same-site")]
    [InlineData("Origin", "https://evil.example")]
    [InlineData("Origin", "null")]
    public async Task Another_site_cannot_change_or_open_anything(string header, string value)
    {
        var id = await AddAsync();
        var multipart = new MultipartFormDataContent { { Body(Pdf()), "file", "a.pdf" } };
        HttpRequestMessage[] requests =
        [
            new(HttpMethod.Post, "/api/files?courseCode=CMSC%20141&name=a.pdf") { Content = Body(Pdf()) },
            new(HttpMethod.Post, "/api/files?courseCode=CMSC%20141&name=a.pdf") { Content = multipart },
            new(HttpMethod.Post, $"/api/files/{id}/open"),
            new(HttpMethod.Delete, $"/api/files/{id}"),
            new(HttpMethod.Post, "/api/tasks") { Content = JsonContent.Create(new { title = "x", type = "other", priority = "low" }) },
        ];

        foreach (var request in requests)
        {
            request.Headers.Add(header, value);
            Assert.Equal(HttpStatusCode.Forbidden, (await _client.SendAsync(request)).StatusCode);
        }

        Assert.Single(Copies());
        Assert.Empty(_factory.Opener.Opened);
    }

    [Theory]
    [InlineData("Sec-Fetch-Site", "same-origin")]
    [InlineData("Origin", "http://localhost")]
    public async Task The_app_itself_is_let_through(string header, string value)
    {
        var id = await AddAsync();
        var request = new HttpRequestMessage(HttpMethod.Post, $"/api/files/{id}/open");
        request.Headers.Add(header, value);

        Assert.Equal(HttpStatusCode.NoContent, (await _client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task A_name_other_than_this_computer_is_refused_so_a_rebound_domain_reads_nothing()
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "http://evil.example/api/files");

        Assert.Equal(HttpStatusCode.Forbidden, (await _client.SendAsync(request)).StatusCode);
    }

    [Theory]
    [InlineData("text/plain")]
    [InlineData("multipart/form-data")]
    public async Task An_upload_must_be_sent_as_raw_bytes_so_a_form_cannot_make_one(string type)
    {
        var response = await _client.PostAsync("/api/files?courseCode=CMSC%20141&name=a.pdf", Body(Pdf(), type));

        Assert.Equal(HttpStatusCode.UnsupportedMediaType, response.StatusCode);
        Assert.Empty(Copies());
    }

    [Fact]
    public async Task Open_outside_opens_the_stored_copy_inside_the_files_folder()
    {
        var id = await AddAsync();

        Assert.Equal(HttpStatusCode.NoContent, (await _client.PostAsync($"/api/files/{id}/open", null)).StatusCode);
        Assert.Equal(Assert.Single(Copies()), Assert.Single(_factory.Opener.Opened));
        Assert.Equal(HttpStatusCode.MethodNotAllowed, (await _client.GetAsync($"/api/files/{id}/open")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsync("/api/files/999/open", null)).StatusCode);
    }

    [Fact]
    public async Task A_missing_copy_is_said_and_can_be_pointed_to_again()
    {
        var id = await AddAsync();
        File.Delete(Assert.Single(Copies()));

        Assert.True((await ListAsync())[0].GetProperty("missing").GetBoolean());
        Assert.Equal(HttpStatusCode.Gone, (await _client.PostAsync($"/api/files/{id}/open", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Gone, (await _client.GetAsync($"/api/files/{id}/pages/1")).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await _client.PutAsync($"/api/files/{id}/content", Body(Pdf("again")))).StatusCode);
        Assert.False((await ListAsync())[0].GetProperty("missing").GetBoolean());
    }

    [Fact]
    public async Task Delete_removes_the_row_and_copy_and_Undo_brings_both_back_with_highlights()
    {
        var id = await AddAsync(more: "&week=7");
        var copy = Assert.Single(Copies());
        await _client.PostJsonAsync($"/api/files/{id}/highlights", new { page = 2, text = "keep splitting", position = new[] { 0.1, 0.2, 0.3, 0.02 } });
        var before = await _client.GetStringAsync("/api/export");

        var response = await _client.DeleteAsync($"/api/files/{id}");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var trash = (await response.JsonAsync()).GetProperty("trashId").GetString();
        Assert.Empty(Copies());
        Assert.Equal(0, (await ListAsync()).GetArrayLength());

        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsync($"/api/files/trash/{trash}/restore", null)).StatusCode);
        Assert.Equal(copy, Assert.Single(Copies()));
        Assert.Equal(before, await _client.GetStringAsync("/api/export"));
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsync($"/api/files/trash/{trash}/restore", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.PostAsync("/api/files/trash/..%5C..%5Cnoxyn/restore", null)).StatusCode);
    }

    [Fact]
    public async Task A_file_another_program_has_open_stays_on_the_shelf()
    {
        var id = await AddAsync();
        var copy = Assert.Single(Copies());
        var trash = Path.Combine(_factory.DataDir, "files-trash");

        using (File.Open(copy, FileMode.Open, FileAccess.ReadWrite, FileShare.ReadWrite))
        {
            var response = await _client.DeleteAsync($"/api/files/{id}");

            Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
            Assert.Equal("Close this file in the other program first, then try again.", (await response.JsonAsync()).GetProperty("detail").GetString());
            Assert.Equal(1, (await ListAsync()).GetArrayLength());
            Assert.Equal(copy, Assert.Single(Copies()));
            Assert.Empty(Directory.Exists(trash) ? Directory.GetFiles(trash) : []);
        }
    }

    [Fact]
    public async Task Find_it_succeeds_when_the_old_copy_cannot_be_deleted()
    {
        var id = await AddAsync();
        var old = Assert.Single(Copies());

        using (File.Open(old, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            Assert.Equal(HttpStatusCode.OK, (await _client.PutAsync($"/api/files/{id}/content", Body(Pdf("newer")))).StatusCode);
        }

        Assert.False((await ListAsync())[0].GetProperty("missing").GetBoolean());
        Assert.Equal(2, Copies().Length);
    }

    [Fact]
    public async Task A_damaged_or_locked_trash_record_is_skipped_and_the_rest_are_purged()
    {
        var store = _factory.Services.GetRequiredService<FileStore>();
        var trash = Path.Combine(_factory.DataDir, "files-trash");
        async Task<string> DeleteOneAsync()
        {
            var response = await _client.DeleteAsync($"/api/files/{await AddAsync()}");
            return Path.Combine(trash, (await response.JsonAsync()).GetProperty("trashId").GetString() + ".json");
        }

        var (locked, held, good) = (await DeleteOneAsync(), await DeleteOneAsync(), await DeleteOneAsync());
        var damaged = Path.Combine(trash, new string('0', 32) + ".json");
        var empty = Path.Combine(trash, new string('1', 32) + ".json");
        await File.WriteAllTextAsync(damaged, "{ half a rec");
        await File.WriteAllTextAsync(empty, "{}");
        var heldCopy = Path.Combine(trash, JsonDocument.Parse(await File.ReadAllTextAsync(held)).RootElement.GetProperty("File").GetProperty("StoredName").GetString()!);

        using (File.Open(locked, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        using (File.Open(heldCopy, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            store.PurgeTrash(DateTime.UtcNow.AddDays(31));
        }

        Assert.False(File.Exists(good));
        Assert.True(File.Exists(locked));
        Assert.True(File.Exists(held));
        Assert.True(File.Exists(damaged));
        Assert.True(File.Exists(empty));
    }

    [Fact]
    public async Task Undo_keeps_the_delete_until_the_database_has_saved()
    {
        var id = await AddAsync();
        var trash = (await (await _client.DeleteAsync($"/api/files/{id}")).JsonAsync()).GetProperty("trashId").GetString();
        async Task SqlAsync(string sql)
        {
            using var scope = _factory.Services.CreateScope();
            await scope.ServiceProvider.GetRequiredService<NoxynDbContext>().Database.ExecuteSqlRawAsync(sql);
        }

        await SqlAsync("CREATE TRIGGER NoFiles BEFORE INSERT ON Files BEGIN SELECT RAISE(ABORT, 'full disk'); END");
        try
        {
            Assert.False((await _client.PostAsync($"/api/files/trash/{trash}/restore", null)).IsSuccessStatusCode);
        }
        catch (Exception ex) when (ex is not Xunit.Sdk.XunitException)
        {
            // The test server passes the database's own error on.
        }

        await SqlAsync("DROP TRIGGER NoFiles");

        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsync($"/api/files/trash/{trash}/restore", null)).StatusCode);
        Assert.False((await ListAsync())[0].GetProperty("missing").GetBoolean());
    }

    [Fact]
    public async Task Undo_after_a_restore_brought_the_row_back_loses_nothing()
    {
        var id = await AddAsync();
        var copy = Assert.Single(Copies());
        await _client.PostJsonAsync($"/api/files/{id}/highlights", new { page = 2, text = "keep splitting", position = new[] { 0.1, 0.2, 0.3, 0.02 } });
        var export = await _client.GetStringAsync("/api/export");
        var trash = (await (await _client.DeleteAsync($"/api/files/{id}")).JsonAsync()).GetProperty("trashId").GetString();
        var restore = await _client.PostAsync("/api/restore", new StringContent(export, Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.OK, restore.StatusCode);
        Assert.True((await ListAsync())[0].GetProperty("missing").GetBoolean());

        var undo = await _client.PostAsync($"/api/files/trash/{trash}/restore", null);

        Assert.Equal(HttpStatusCode.OK, undo.StatusCode);
        Assert.Equal(id, (await undo.JsonAsync()).GetProperty("id").GetInt32());
        Assert.Equal(1, (await ListAsync()).GetArrayLength());
        Assert.False((await ListAsync())[0].GetProperty("missing").GetBoolean());
        Assert.Equal(copy, Assert.Single(Copies()));
        Assert.Equal(1, (await _client.GetFromJsonAsync<JsonElement>($"/api/files/{id}/highlights")).GetArrayLength());
    }

    [Fact]
    public async Task A_page_is_rendered_once_then_served_from_the_cache()
    {
        var id = await AddAsync();

        var first = await _client.GetAsync($"/api/files/{id}/pages/2");
        var second = await _client.GetAsync($"/api/files/{id}/pages/2");

        Assert.Equal("image/png", first.Content.Headers.ContentType!.MediaType);
        Assert.Equal(await first.Content.ReadAsByteArrayAsync(), await second.Content.ReadAsByteArrayAsync());
        Assert.Equal(1, _factory.Reader.Renders);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/files/{id}/pages/4")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await _client.GetAsync($"/api/files/{id}/pages/0")).StatusCode);
        Assert.All(_factory.Reader.Paths, p => Assert.StartsWith(FilesDir, p));
    }

    [Fact]
    public async Task The_page_cache_stays_under_its_cap_by_dropping_the_oldest()
    {
        var dir = Path.Combine(_factory.DataDir, "cap");
        Directory.CreateDirectory(dir);
        for (var i = 0; i < 5; i++)
        {
            var path = Path.Combine(dir, $"{i}.png");
            await File.WriteAllBytesAsync(path, new byte[100]);
            File.SetLastWriteTimeUtc(path, new DateTime(2027, 1, 1 + i, 0, 0, 0, DateTimeKind.Utc));
        }

        PageCache.Trim(dir, 250);

        Assert.Equal(["3.png", "4.png"], Directory.GetFiles(dir).Select(Path.GetFileName).Order());
    }

    [Fact]
    public async Task The_current_page_and_highlights_are_kept()
    {
        var id = await AddAsync();

        Assert.Equal(HttpStatusCode.OK, (await _client.PatchAsJsonAsync($"/api/files/{id}", new { currentPage = 2 })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PatchAsJsonAsync($"/api/files/{id}", new { currentPage = 9 })).StatusCode);
        Assert.Equal(2, (await ListAsync())[0].GetProperty("currentPage").GetInt32());

        var made = await _client.PostJsonAsync($"/api/files/{id}/highlights", new { page = 2, text = "  keep splitting  ", position = new[] { 0.1, 0.2, 0.3, 0.02 } });
        Assert.Equal("keep splitting", made.GetProperty("text").GetString());
        var list = await _client.GetFromJsonAsync<JsonElement>($"/api/files/{id}/highlights");
        Assert.Equal(1, list.GetArrayLength());
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync($"/api/files/{id}/highlights", new { page = 9, text = "x", position = new[] { 0.1, 0.2, 0.3, 0.02 } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync($"/api/files/{id}/highlights", new { page = 1, text = "x", position = new[] { 0.1 } })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await _client.DeleteAsync($"/api/files/{id}/highlights/{made.GetProperty("id").GetInt32()}")).StatusCode);
    }

    [Fact]
    public async Task A_syllabus_is_read_from_its_pages()
    {
        await _client.PutAsJsonAsync("/api/semester", new { startDate = "2027-01-19", endDate = "2027-06-01" });
        _factory.Reader.Pages =
        [
            new PageText(1, 100, 100, [new("Midterm: March 10", 0.1, 0.1, 0.5, 0.02), new("Exams 60%", 0.1, 0.3, 0.3, 0.02), new("Papers 40%", 0.1, 0.4, 0.3, 0.02)]),
        ];
        var id = await AddAsync(more: "&syllabus=true");

        var read = await _client.GetFromJsonAsync<JsonElement>($"/api/files/{id}/syllabus");

        Assert.Equal("2027-03-10", read.GetProperty("dates")[0].GetProperty("date").GetString());
        Assert.Equal(60, read.GetProperty("grade")[0].GetProperty("percent").GetInt32());
        Assert.Equal(0, read.GetProperty("weeks").GetArrayLength());
    }
}
