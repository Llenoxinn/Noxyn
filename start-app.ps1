# Starts Noxyn as a lightweight desktop window backed by the local API and a system-tray icon.
# Leaves start.ps1 and the two-process web dev setup unchanged; both share the same origin, DB and settings.
# Usage:  powershell -ExecutionPolicy Bypass -File start-app.ps1 [-Rebuild] [-Port 5190]
param(
    [switch]$Rebuild,
    [int]$Port = 5190
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$url = "http://localhost:$Port"

function Open-AppWindow {
    param([string]$TargetUrl)
    $candidates = @(
        "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
        "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
        "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe"
    )
    foreach ($browser in $candidates) {
        if (Test-Path $browser) {
            Start-Process -FilePath $browser -ArgumentList "--app=$TargetUrl"
            return
        }
    }
    Start-Process $TargetUrl
}

# Reuse the running API if Noxyn is already listening on this port.
if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
    Open-AppWindow -TargetUrl $url
    exit 0
}

$webDist = Join-Path $root 'web\dist'
$indexFile = Join-Path $webDist 'index.html'
if ($Rebuild -or -not (Test-Path $indexFile)) {
    npm run build --prefix "$root\web"
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

$apiExe = Join-Path $root 'src\Noxyn.Api\bin\Release\net10.0\Noxyn.Api.exe'
if ($Rebuild -or -not (Test-Path $apiExe)) {
    dotnet build "$root\src\Noxyn.Api" -c Release
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = $apiExe
$psi.Arguments = "--urls $url --Noxyn:WebDist=`"$webDist`""
$psi.WorkingDirectory = Join-Path $root 'src\Noxyn.Api'
$psi.CreateNoWindow = $true
$psi.UseShellExecute = $false

$apiProc = New-Object System.Diagnostics.Process
$apiProc.StartInfo = $psi
$apiProc.EnableRaisingEvents = $true

$icoPath = Join-Path $root 'web\public\noxyn.ico'
$trayIcon = $null
$trayMenu = $null
$tray = $null
$context = New-Object System.Windows.Forms.ApplicationContext

try {
    [void]$apiProc.Start()

    $ready = $false
    for ($i = 0; $i -lt 60; $i++) {
        if ($apiProc.HasExited) {
            throw "Noxyn.Api exited early with code $($apiProc.ExitCode)."
        }
        try {
            Invoke-WebRequest "$url/api/courses" -UseBasicParsing -TimeoutSec 1 | Out-Null
            $ready = $true
            break
        } catch {
            Start-Sleep -Milliseconds 500
        }
    }
    if (-not $ready) {
        throw "Noxyn did not answer on $url within 30 seconds."
    }

    $trayMenu = New-Object System.Windows.Forms.ContextMenuStrip

    $openItem = New-Object System.Windows.Forms.ToolStripMenuItem 'Open Noxyn'
    $openItem.Add_Click({ Open-AppWindow -TargetUrl $url })
    [void]$trayMenu.Items.Add($openItem)

    $browserItem = New-Object System.Windows.Forms.ToolStripMenuItem 'Open in Browser'
    $browserItem.Add_Click({ Start-Process $url })
    [void]$trayMenu.Items.Add($browserItem)

    [void]$trayMenu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))

    $quitItem = New-Object System.Windows.Forms.ToolStripMenuItem 'Quit Noxyn'
    $quitItem.Add_Click({ $context.ExitThread() })
    [void]$trayMenu.Items.Add($quitItem)

    $tray = New-Object System.Windows.Forms.NotifyIcon
    if (Test-Path $icoPath) {
        $trayIcon = New-Object System.Drawing.Icon $icoPath
        $tray.Icon = $trayIcon
    } else {
        $tray.Icon = [System.Drawing.SystemIcons]::Application
    }
    $tray.Text = "Noxyn (localhost:$Port)"
    $tray.ContextMenuStrip = $trayMenu
    $tray.Visible = $true
    $tray.Add_DoubleClick({ Open-AppWindow -TargetUrl $url })

    # Close the tray icon if the API process stops outside the menu.
    $apiProc.Add_Exited({
        try { $context.ExitThread() } catch {}
    })

    Open-AppWindow -TargetUrl $url
    [System.Windows.Forms.Application]::Run($context)
} finally {
    if ($tray) {
        $tray.Visible = $false
        $tray.Dispose()
    }
    if ($trayMenu) { $trayMenu.Dispose() }
    if ($trayIcon) { $trayIcon.Dispose() }
    if ($apiProc -and -not $apiProc.HasExited) {
        try { $apiProc.Kill() } catch {}
    }
    if ($apiProc) { $apiProc.Dispose() }
    $context.Dispose()
}
