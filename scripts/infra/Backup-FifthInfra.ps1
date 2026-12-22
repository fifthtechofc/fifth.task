. "$PSScriptRoot\FifthInfra.Common.ps1"
Assert-DockerReady
New-Item -ItemType Directory -Force -Path $BackupRoot | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$dest = Join-Path $BackupRoot $stamp
New-Item -ItemType Directory -Force -Path $dest | Out-Null

Write-Host "Dumping database to $dest"
$dumpPath = Join-Path $dest "postgres.sql"
$envFile = Join-Path $InfraDir ".env"
$passwordLine = Select-String -Path $envFile -Pattern "^POSTGRES_PASSWORD=" | Select-Object -First 1
if (-not $passwordLine) { throw "POSTGRES_PASSWORD missing from infra/supabase/.env" }
$pgPassword = $passwordLine.Line.Substring("POSTGRES_PASSWORD=".Length)

cmd /c "docker exec -e PGPASSWORD=$pgPassword supabase-db pg_dumpall -U postgres --clean --if-exists > `"$dumpPath`""
if ($LASTEXITCODE -ne 0) { throw "pg_dumpall failed" }

Copy-Item (Join-Path $InfraDir ".env") (Join-Path $dest "supabase.env")
$storageSrc = Join-Path $InfraDir "volumes\storage"
if (Test-Path $storageSrc) {
  Copy-Item $storageSrc (Join-Path $dest "storage") -Recurse
}

$gzip = Join-Path $dest "postgres.sql.gz"
& tar -czf $gzip -C $dest "postgres.sql"
if ($LASTEXITCODE -ne 0) { throw "Could not compress database dump" }
Remove-Item $dumpPath

$archive = Join-Path $dest "SHA256SUMS.txt"
Get-ChildItem $dest -Recurse -File | Where-Object { $_.Name -ne "SHA256SUMS.txt" } | ForEach-Object {
  $hash = Get-FileHash $_.FullName -Algorithm SHA256
  "{0}  {1}" -f $hash.Hash, $_.FullName.Substring($dest.Length + 1) | Add-Content $archive
}

$keep = 14
$dirs = Get-ChildItem $BackupRoot -Directory | Sort-Object Name -Descending
if ($dirs.Count -gt $keep) {
  $dirs | Select-Object -Skip $keep | ForEach-Object {
    Write-Host ("Removing old backup " + $_.Name)
    Remove-Item $_.FullName -Recurse -Force
  }
}

Write-Host "Backup complete: $dest"
Write-Host "Copy this folder to another disk. A backup on the same computer does not survive a disk failure."
