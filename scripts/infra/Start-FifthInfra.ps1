. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
Write-Host "Starting Fifth Tasks infrastructure..."
Invoke-FifthCompose up -d --remove-orphans
Invoke-FifthCompose ps
