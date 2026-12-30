# Noxyn's PDF helper: Windows' own PDF renderer (Windows.Data.Pdf) and text reader (Windows.Media.Ocr).
# Windows PowerShell 5.1. The API passes server-made paths as separate arguments, never a user's file name.
# Writes one JSON object to stdout. Exit codes: 2 damaged, 3 password, 4 no text reader, 1 anything else.
param(
    [Parameter(Mandatory)][ValidateSet('probe', 'count', 'render', 'read')][string]$Mode,
    [string]$Pdf,
    [int]$Page = 1,
    [int]$LastPage = 1,
    [int]$Width = 1400,
    [string]$Out
)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object Text.UTF8Encoding $false
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
    $null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType = WindowsRuntime]
    $null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType = WindowsRuntime]
    $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
    $null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime]
    $methods = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
    $asOperation = $methods | Where-Object { $_.IsGenericMethod -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
    $asAction = $methods | Where-Object { -not $_.IsGenericMethod -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
    function Wait-Result($operation, $type) { $task = $asOperation.MakeGenericMethod($type).Invoke($null, @($operation)); $task.Wait(); $task.Result }

    $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
    if ($Mode -eq 'probe') { if (-not $engine) { exit 4 }; '{}'; exit 0 }

    $file = Wait-Result ([Windows.Storage.StorageFile]::GetFileFromPathAsync($Pdf)) ([Windows.Storage.StorageFile])
    try {
        $document = Wait-Result ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
    } catch {
        # 0x8007052B is ERROR_WRONG_PASSWORD; any other failure to open means the file is damaged.
        for ($e = $_.Exception; $e; $e = $e.InnerException) { if ($e.HResult -eq -2147023573) { exit 3 } }
        exit 2
    }

    function Get-PageStream($number, $width) {
        $source = $document.GetPage($number - 1)
        $options = New-Object Windows.Data.Pdf.PdfPageRenderOptions
        $options.DestinationWidth = $width
        $stream = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
        $asAction.Invoke($null, @($source.RenderToStreamAsync($stream, $options))).Wait()
        $source.Dispose()
        $stream
    }

    if ($Mode -eq 'count') { "{`"pages`":$($document.PageCount)}"; exit 0 }

    if ($Mode -eq 'render') {
        $stream = Get-PageStream $Page $Width
        $source = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream.GetInputStreamAt(0))
        $target = [IO.File]::Create($Out)
        try { $source.CopyTo($target) } finally { $target.Close() }
        '{}'
        exit 0
    }

    if (-not $engine) { exit 4 }
    $pages = @()
    for ($n = $Page; $n -le [Math]::Min($LastPage, $document.PageCount); $n++) {
        $stream = Get-PageStream $n $Width
        $decoder = Wait-Result ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
        $bitmap = Wait-Result ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
        $result = Wait-Result ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
        $w = [double]$bitmap.PixelWidth
        $h = [double]$bitmap.PixelHeight
        $lines = @(foreach ($line in $result.Lines) {
                $x1 = $w; $y1 = $h; $x2 = 0; $y2 = 0
                foreach ($word in $line.Words) {
                    $box = $word.BoundingRect
                    $x1 = [Math]::Min($x1, $box.X); $y1 = [Math]::Min($y1, $box.Y)
                    $x2 = [Math]::Max($x2, $box.X + $box.Width); $y2 = [Math]::Max($y2, $box.Y + $box.Height)
                }
                @{ text = $line.Text; x = $x1 / $w; y = $y1 / $h; w = ($x2 - $x1) / $w; h = ($y2 - $y1) / $h }
            })
        $pages += @{ page = $n; width = [int]$w; height = [int]$h; lines = $lines }
        $bitmap.Dispose()
    }
    ConvertTo-Json -Compress -Depth 5 -InputObject @{ read = @($pages) }
    exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
