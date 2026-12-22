. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
Write-Host "Stopping containers. Volumes are kept."
Invoke-FifthCompose stop
Invoke-FifthCompose ps
