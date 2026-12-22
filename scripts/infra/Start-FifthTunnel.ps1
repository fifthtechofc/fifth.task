$ErrorActionPreference = "Stop"
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$config = Join-Path $repoRoot "infra\cloudflare\config.yml"
$cert = Join-Path $env:USERPROFILE ".cloudflared\cert.pem"

if (-not (Get-Command cloudflared -ErrorAction SilentlyContinue)) {
  throw "cloudflared is not installed."
}
if (-not (Test-Path $cert)) {
  Write-Host "Cloudflare Tunnel is not logged in."
  Write-Host "A named tunnel needs a domain already on a free Cloudflare account."
  Write-Host "Quick Tunnels are not used here because the address changes and is not a team URL."
  Write-Host "When the domain is ready, run: cloudflared tunnel login"
  exit 2
}
if (-not (Test-Path $config)) {
  Write-Host "Missing infra/cloudflare/config.yml."
  Write-Host "Copy infra/cloudflare/config.yml.example and set the hostname and tunnel id."
  exit 2
}

& (Join-Path $PSScriptRoot "Start-FifthProxy.ps1")

& cloudflared tunnel --config $config run
exit $LASTEXITCODE
