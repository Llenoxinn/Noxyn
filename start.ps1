# Starts Noxyn on one port: builds the UI, runs the API in Release, and opens the browser when it answers.
# Usage, from anywhere:  powershell -ExecutionPolicy Bypass -File start.ps1
# Ctrl+C stops it. The two-process dev setup (npm run dev + dotnet run) is unchanged.
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$port = 5190
$url = "http://localhost:$port"

# Something else on the port would get the browser instead of Noxyn, so stop early with a clear message.
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
    Write-Host "Port $port is already in use. Is Noxyn already running? Close it and try again."
    exit 1
}

Write-Host 'Building the UI...'
npm run build --prefix "$root\web"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

# Opens the browser once the API answers, while the API runs in this window.
$opener = Start-Job -ArgumentList $url -ScriptBlock {
    param($u)
    for ($i = 0; $i -lt 120; $i++) {
        try {
            Invoke-WebRequest "$u/api/courses" -UseBasicParsing -TimeoutSec 2 | Out-Null
            Start-Process $u
            return
        } catch {
            Start-Sleep -Seconds 1
        }
    }
}

$code = 1
try {
    Write-Host "Starting Noxyn on $url (Ctrl+C to stop)..."
    & dotnet run --project "$root\src\Noxyn.Api" -c Release --no-launch-profile --urls $url -- "--Noxyn:WebDist=$root\web\dist"
    $code = $LASTEXITCODE
} finally {
    Stop-Job $opener -ErrorAction SilentlyContinue
    Remove-Job $opener -Force -ErrorAction SilentlyContinue
}
exit $code
