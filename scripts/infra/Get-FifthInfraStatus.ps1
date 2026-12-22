. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
Invoke-FifthCompose ps -a
