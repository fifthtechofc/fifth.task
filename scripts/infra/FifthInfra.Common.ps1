$ErrorActionPreference = "Stop"

$script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$script:InfraDir = Join-Path $RepoRoot "infra\supabase"
$script:BackupRoot = Join-Path $RepoRoot "infra\backups"
$script:ComposeFiles = @(
  "-f", (Join-Path $InfraDir "docker-compose.yml"),
  "-f", (Join-Path $InfraDir "docker-compose.fifth.yml")
)

function Invoke-FifthCompose {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$ComposeArgs)
  Push-Location $InfraDir
  try {
    & docker compose @ComposeFiles @ComposeArgs
    if ($LASTEXITCODE -ne 0) {
      throw "docker compose failed with exit $LASTEXITCODE"
    }
  } finally {
    Pop-Location
  }
}

function Assert-DockerReady {
  & docker info *> $null
  if ($LASTEXITCODE -ne 0) {
    throw "Docker is not running. Start Docker Desktop and wait until the engine is ready."
  }
}
