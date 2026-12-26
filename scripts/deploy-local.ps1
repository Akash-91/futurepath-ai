[CmdletBinding()]
param([switch]$SkipGitPull, [switch]$SkipDatabaseBackup, [switch]$NoCache)
$ErrorActionPreference = "Stop"
$Branch = "feature/architecture-explorer"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

function Step([string]$Message) { Write-Host ""; Write-Host "==> $Message" -ForegroundColor Cyan }
function Wait-ForTcp([string]$HostName, [int]$Port, [int]$TimeoutSeconds = 120) {
  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    $test = Test-NetConnection -ComputerName $HostName -Port $Port -WarningAction SilentlyContinue
    if ($test.TcpTestSucceeded) { return }
    Start-Sleep -Seconds 3
  }
  throw "Timed out waiting for $($HostName):$Port."
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) { throw "Git is required." }
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Docker Desktop is required." }

Step "Check project branch and local changes"
$branchNow = (git branch --show-current).Trim()
if ($branchNow -ne $Branch) { throw "You are on '$branchNow'; expected '$Branch'. Switch branches deliberately." }
$changes = git status --porcelain
if ($LASTEXITCODE -ne 0) { throw "Could not read Git status." }
if (-not $SkipGitPull) {
  if ($changes) { git status --short; throw "Local changes detected. Nothing was pulled or overwritten. Commit/stash/review them, then rerun." }
  Step "Pull latest pushed code"
  git pull --ff-only origin $Branch
  if ($LASTEXITCODE -ne 0) { throw "Git pull failed." }
} else { Write-Host "Skipping Git pull as requested." -ForegroundColor Yellow }

Step "Validate Docker Compose configuration"
docker compose config --quiet
if ($LASTEXITCODE -ne 0) { throw "Docker Compose configuration is invalid." }

Step "Start database and Redis, preserving existing named volumes"
docker compose up -d db redis
if ($LASTEXITCODE -ne 0) { throw "Could not start database/Redis." }
Wait-ForTcp -HostName "127.0.0.1" -Port 5433
docker compose ps

if (-not $SkipDatabaseBackup) {
  Step "Back up PostgreSQL before application startup and migrations"
  $backupDir = Join-Path $Root "backups"
  New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  $backupFile = Join-Path $backupDir "futurepath-$stamp.dump"
  docker compose exec -T db pg_dump -U futurepath -d futurepath -Fc -f /tmp/futurepath-predeploy.dump
  if ($LASTEXITCODE -ne 0) { throw "PostgreSQL backup failed. Application images were not rebuilt." }
  docker cp futurepath-db:/tmp/futurepath-predeploy.dump $backupFile
  if ($LASTEXITCODE -ne 0 -or -not (Test-Path $backupFile) -or (Get-Item $backupFile).Length -eq 0) { throw "Could not copy a valid PostgreSQL backup to $backupFile." }
  docker compose exec -T db rm -f /tmp/futurepath-predeploy.dump | Out-Null
  Write-Host "Database backup created: $backupFile" -ForegroundColor Green
} else { Write-Host "Database backup skipped by request." -ForegroundColor Yellow }

Step "Build API, worker and frontend images"
$buildArgs = @("compose", "build")
if ($NoCache) { $buildArgs += "--no-cache" }
$buildArgs += @("api", "worker", "frontend")
& docker @buildArgs
if ($LASTEXITCODE -ne 0) { throw "Docker image build failed. Inspect output; database volumes were not removed." }

Step "Start or recreate all application services"
docker compose up -d
if ($LASTEXITCODE -ne 0) { throw "Docker Compose failed to start the application." }

Step "Wait for frontend and API"
Wait-ForTcp -HostName "127.0.0.1" -Port 3000 -TimeoutSeconds 180
Wait-ForTcp -HostName "127.0.0.1" -Port 8000 -TimeoutSeconds 180

Step "Check application HTTP responses"
$frontendOk = $false
$apiOk = $false
try {
  $front = Invoke-WebRequest -Uri "http://localhost:3000/welcome" -UseBasicParsing -TimeoutSec 20
  $frontendOk = ($front.StatusCode -ge 200 -and $front.StatusCode -lt 400)
} catch { Write-Host "Frontend HTTP check failed: $($_.Exception.Message)" -ForegroundColor Yellow }
try {
  $api = Invoke-WebRequest -Uri "http://localhost:8000/docs" -UseBasicParsing -TimeoutSec 20
  $apiOk = ($api.StatusCode -ge 200 -and $api.StatusCode -lt 400)
} catch { Write-Host "API HTTP check failed: $($_.Exception.Message)" -ForegroundColor Yellow }

Step "Container status"
docker compose ps
if (-not $frontendOk -or -not $apiOk) {
  Step "Recent API and frontend logs"
  docker compose logs --tail=100 api frontend
  throw "One or more HTTP checks failed. Review logs above."
}

Write-Host ""
Write-Host "FuturePath AI is running." -ForegroundColor Green
Write-Host "Frontend: http://localhost:3000/welcome"
Write-Host "Architecture: http://localhost:3000/architecture"
Write-Host "Learning analytics: http://localhost:3000/architecture/learning-analytics"
Write-Host "API docs: http://localhost:8000/docs"
Write-Host "Database volume was preserved. No down -v or volume deletion was run." -ForegroundColor Green
