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

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

function Show-StartupError {
    param([string]$Message)
    try {
        $logDir = Join-Path $env:LOCALAPPDATA 'Noxyn'
        New-Item -ItemType Directory -Force -Path $logDir | Out-Null
        $stamp = Get-Date -Format 'yyyy-MM-dd HH:mm:ss'
        Add-Content -Path (Join-Path $logDir 'start-app-error.log') -Value "[$stamp] $Message"
    } catch {}
    $hidden = $false
    try { $hidden = (Get-Process -Id $PID).MainWindowHandle -eq [IntPtr]::Zero } catch {}
    if ($hidden -and [Environment]::UserInteractive) {
        [void][System.Windows.Forms.MessageBox]::Show(
            $Message,
            'Noxyn could not start',
            [System.Windows.Forms.MessageBoxButtons]::OK,
            [System.Windows.Forms.MessageBoxIcon]::Error
        )
    } else {
        Write-Error $Message
    }
}

$apiProc = $null
$trayIcon = $null
$trayMenu = $null
$tray = $null
$watchTimer = $null
$context = New-Object System.Windows.Forms.ApplicationContext

try {
    # Reuse the running API if Noxyn is already listening on this port (unless -Rebuild was requested).
    if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
        if ($Rebuild) {
            throw "Noxyn is already running on port $Port. Quit it from the tray icon first, then run start-app.ps1 -Rebuild."
        }
        Open-AppWindow -TargetUrl $url
        exit 0
    }

    $webDist = Join-Path $root 'web\dist'
    $indexFile = Join-Path $webDist 'index.html'
    if ($Rebuild -or -not (Test-Path $indexFile)) {
        npm run build --prefix "$root\web"
        if ($LASTEXITCODE -ne 0) { throw "Web build failed with exit code $LASTEXITCODE." }
    }

    $apiExe = Join-Path $root 'src\Noxyn.Api\bin\Release\net10.0\Noxyn.Api.exe'
    if ($Rebuild -or -not (Test-Path $apiExe)) {
        dotnet build "$root\src\Noxyn.Api" -c Release
        if ($LASTEXITCODE -ne 0) { throw "API build failed with exit code $LASTEXITCODE." }
    }

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $apiExe
    $psi.Arguments = "--urls $url --Noxyn:WebDist=`"$webDist`""
    $psi.WorkingDirectory = Join-Path $root 'src\Noxyn.Api'
    $psi.CreateNoWindow = $true
    $psi.UseShellExecute = $false

    $apiProc = New-Object System.Diagnostics.Process
    $apiProc.StartInfo = $psi

    $icoPath = Join-Path $root 'web\public\noxyn.ico'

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

    # Poll on the WinForms UI thread so exiting the API externally cleanly closes the tray loop.
    $watchTimer = New-Object System.Windows.Forms.Timer
    $watchTimer.Interval = 1500
    $watchTimer.Add_Tick({
        if ($apiProc.HasExited) {
            $watchTimer.Stop()
            $context.ExitThread()
        }
    })
    $watchTimer.Start()

    Open-AppWindow -TargetUrl $url
    [System.Windows.Forms.Application]::Run($context)
} catch {
    Show-StartupError $_.Exception.Message
    exit 1
} finally {
    if ($watchTimer) {
        $watchTimer.Stop()
        $watchTimer.Dispose()
    }
    if ($tray) {
        $tray.Visible = $false
        $tray.Dispose()
    }
    if ($trayMenu) { $trayMenu.Dispose() }
    if ($trayIcon) { $trayIcon.Dispose() }
    if ($apiProc) {
        try { if (-not $apiProc.HasExited) { $apiProc.Kill() } } catch {}
        $apiProc.Dispose()
    }
    $context.Dispose()
}
