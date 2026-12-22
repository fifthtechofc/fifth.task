. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
Write-Host "Restarting containers. Volumes are kept."
Invoke-FifthCompose restart
Invoke-FifthCompose ps
