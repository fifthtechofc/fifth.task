$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$caddyfile = Join-Path $repoRoot "infra\cloudflare\Caddyfile"

function Get-FifthCaddy {
  $command = Get-Command caddy -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }

  $winget = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages\CaddyServer.Caddy_Microsoft.Winget.Source_8wekyb3d8bbwe\caddy.exe"
  if (Test-Path $winget) { return $winget }

  throw "Caddy is not installed."
}

$listening = Get-NetTCPConnection -LocalPort 8088 -State Listen -ErrorAction SilentlyContinue
if ($listening) {
  $publicBind = $listening | Where-Object { $_.LocalAddress -notin @("127.0.0.1", "::1") }
  if ($publicBind) {
    throw "Port 8088 is listening beyond localhost. Stop that process before starting the Fifth Tasks proxy."
  }
  Write-Host "Caddy is already listening on 127.0.0.1:8088."
  return
}

$caddy = Get-FifthCaddy
$logDir = Join-Path $repoRoot "infra\cloudflare\logs"
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$stdout = Join-Path $logDir "caddy.out.log"
$stderr = Join-Path $logDir "caddy.err.log"

Start-Process -FilePath $caddy -ArgumentList @("run", "--config", $caddyfile) -WorkingDirectory (Split-Path $caddyfile) -RedirectStandardOutput $stdout -RedirectStandardError $stderr -WindowStyle Hidden
Start-Sleep -Seconds 2

$ready = Get-NetTCPConnection -LocalPort 8088 -State Listen -ErrorAction SilentlyContinue
$publicBind = $ready | Where-Object { $_.LocalAddress -notin @("127.0.0.1", "::1") }
if (-not $ready -or $publicBind) {
  throw "Caddy did not start on 127.0.0.1:8088. Check infra/cloudflare/logs."
}

Write-Host "Caddy is listening on 127.0.0.1:8088."
