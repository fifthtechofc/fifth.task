. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
Invoke-FifthCompose ps
$checks = @(
  "http://127.0.0.1:8000/auth/v1/health",
  "http://127.0.0.1:8000/rest/v1/",
  "http://127.0.0.1:8000/storage/v1/version"
)
$failed = $false
foreach ($url in $checks) {
  try {
    $response = Invoke-WebRequest -Uri $url -Method GET -TimeoutSec 20 -UseBasicParsing
    Write-Host ("OK {0} {1}" -f $response.StatusCode, $url)
  } catch {
    $code = $null
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    if ($code -eq 401) {
      Write-Host ("OK 401 {0} (gateway reachable, key required)" -f $url)
    } else {
      Write-Host ("FAIL {0} {1}" -f $url, $_.Exception.Message)
      $failed = $true
    }
  }
}
if ($failed) { exit 1 }
