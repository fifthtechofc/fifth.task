param(
  [string]$Service = "",
  [int]$Tail = 200
)
. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
if ([string]::IsNullOrWhiteSpace($Service)) {
  Invoke-FifthCompose logs --tail $Tail
} else {
  Invoke-FifthCompose logs --tail $Tail $Service
}
