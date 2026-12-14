<#
.SYNOPSIS
    1-click Windows launcher for DentoBot Glass-Box (Keynote & Explorable Algorithm Lab).

.DESCRIPTION
    Checks Node.js/npm, builds the production dist/ bundle if missing (or when -Rebuild
    is specified), serves dist/ via Vite preview on http://127.0.0.1:4173, and opens
    the browser cleanly once the server is ready.

.PARAMETER Port
    TCP port for Vite preview server. Default: 4173.

.PARAMETER HostAddress
    Bind host address. Default: 127.0.0.1 (use 0.0.0.0 to share on LAN).

.PARAMETER Rebuild
    Forces a clean `npm run build` before serving.

.PARAMETER NoBrowser
    Starts the preview server without automatically opening the browser.

.EXAMPLE
    .\start-dentobot-glassbox.ps1
    .\start-dentobot-glassbox.ps1 -Rebuild
    .\start-dentobot-glassbox.ps1 -Port 4173 -NoBrowser
#>
[CmdletBinding()]
param(
    [int]$Port = 4173,
    [string]$HostAddress = "127.0.0.1",
    [switch]$Rebuild,
    [switch]$NoBrowser
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$RootDir = $PSScriptRoot
$DistIndex = Join-Path $RootDir "dist\index.html"
$NodeModulesDir = Join-Path $RootDir "node_modules"

function Write-Section {
    param([string]$Title)
    Write-Host ""
    Write-Host ("=" * 68) -ForegroundColor DarkCyan
    Write-Host ("  " + $Title) -ForegroundColor Cyan
    Write-Host ("=" * 68) -ForegroundColor DarkCyan
}

Write-Section "DENTOBOT GLASS-BOX - Keynote & Algorithm Lab Launcher"

# 1. Verify Node.js & npm
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Error "Node.js was not found on PATH. Install Node.js 20+ and retry."
    exit 1
}
Write-Host ("[OK] Node.js detected: " + (& node -v).Trim()) -ForegroundColor Green

# 2. Install dependencies & build dist/ if missing
Push-Location $RootDir
try {
    if (-not (Test-Path $NodeModulesDir)) {
        Write-Host "[DentoBot] Installing dependencies (npm ci)..." -ForegroundColor Yellow
        & npm ci
        if ($LASTEXITCODE -ne 0) {
            throw ("npm ci failed with exit code " + $LASTEXITCODE)
        }
    }

    if ($Rebuild -or (-not (Test-Path $DistIndex))) {
        Write-Host "[DentoBot] Building production bundle (npm run build)..." -ForegroundColor Yellow
        & npm run build
        if ($LASTEXITCODE -ne 0) {
            throw ("npm run build failed with exit code " + $LASTEXITCODE)
        }
        Write-Host "[OK] Production dist/ bundle built." -ForegroundColor Green
    }
    else {
        Write-Host "[OK] Production dist/ bundle ready." -ForegroundColor Green
    }
}
finally {
    Pop-Location
}

$openHost = if ($HostAddress -eq "0.0.0.0") { "127.0.0.1" } else { $HostAddress }
$previewUrl = "http://" + $openHost + ":" + $Port

Write-Section "KEYNOTE PRESENTER QUICK-REFERENCE"
Write-Host ("  URL          : " + $previewUrl) -ForegroundColor Green
Write-Host "  Shortcuts    : Left / Right Arrow  -> Previous / Next Keynote Act" -ForegroundColor White
Write-Host "                 Keys 1 - 6          -> Jump directly to Act 1..6" -ForegroundColor White
Write-Host "                 Key P               -> Toggle Speaker Notes & Prof. Nirav Q&A" -ForegroundColor White
Write-Host "  Live 3D Demo : Act 3 -> Click 'FDI 31' -> Play Trajectory (0.088 mm refusal)" -ForegroundColor Gray
Write-Host "                       -> Click 'W7.44 45.0 mm Unlock' (52 survivors unlocked)" -ForegroundColor Gray
Write-Host "  Deep Math    : Top Nav -> 'Explorable Labs' (5 interactive verification modules)" -ForegroundColor Gray
Write-Host ""
Write-Host "  Press Ctrl+C to stop the preview server." -ForegroundColor DarkGray
Write-Host ""

# 3. Open browser once Vite preview responds
$browserJob = $null
if (-not $NoBrowser) {
    $browserJob = Start-Job -ArgumentList $previewUrl -ScriptBlock {
        param($targetUrl)
        for ($i = 0; $i -lt 30; $i++) {
            Start-Sleep -Milliseconds 300
            try {
                $resp = Invoke-WebRequest -Uri $targetUrl -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
                if ($resp.StatusCode -eq 200) {
                    Start-Process $targetUrl
                    break
                }
            }
            catch {
                # Preview server still starting
            }
        }
    }
}

# 4. Serve dist/ with Vite preview
Push-Location $RootDir
try {
    & npx vite preview --port $Port --host $HostAddress --strictPort
    $exitCode = $LASTEXITCODE
}
finally {
    Pop-Location
    if ($browserJob) {
        Stop-Job -Job $browserJob -ErrorAction SilentlyContinue | Out-Null
        Remove-Job -Job $browserJob -Force -ErrorAction SilentlyContinue | Out-Null
    }
}

exit $exitCode
