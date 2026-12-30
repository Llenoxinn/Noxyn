# Creates Noxyn shortcuts on the Desktop and Start Menu that launch start-app.ps1 without a console window.
# Usage:  powershell -ExecutionPolicy Bypass -File install-desktop-shortcut.ps1
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$launcher = Join-Path $root 'start-app.ps1'
$iconPath = Join-Path $root 'web\public\noxyn.ico'

if (-not (Test-Path $launcher)) {
    throw "Could not find $launcher"
}

$shell = New-Object -ComObject WScript.Shell
$targets = @(
    (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Noxyn.lnk'),
    (Join-Path ([Environment]::GetFolderPath('Programs')) 'Noxyn.lnk')
)

foreach ($linkPath in $targets) {
    $shortcut = $shell.CreateShortcut($linkPath)
    $shortcut.TargetPath = 'powershell.exe'
    $shortcut.Arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$launcher`" -Gui"
    $shortcut.WorkingDirectory = $root
    $shortcut.Description = 'Noxyn semester hub'
    if (Test-Path $iconPath) {
        $shortcut.IconLocation = $iconPath
    }
    $shortcut.Save()
    Write-Host "Created $linkPath"
}
