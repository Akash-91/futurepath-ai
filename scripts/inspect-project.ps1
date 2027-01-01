[CmdletBinding()]
param([switch]$IncludeSource)

$ErrorActionPreference = "Continue"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Set-Location $Root
$OutputDir = Join-Path $Root "inspection-reports"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$Report = Join-Path $OutputDir "FuturePath_Inspection_$Timestamp.txt"

function Add-Section([string]$Title) {
    Add-Content -LiteralPath $Report ([Environment]::NewLine + ("=" * 88) + [Environment]::NewLine + $Title + [Environment]::NewLine + ("=" * 88))
}
function Add-Command([string]$Title, [string]$Command) {
    Add-Section $Title
    try {
        $Output = Invoke-Expression $Command 2>&1 | Out-String
        if ([string]::IsNullOrWhiteSpace($Output)) { $Output = "(no output)" }
        Add-Content -LiteralPath $Report $Output
    } catch { Add-Content -LiteralPath $Report "ERROR: $($_.Exception.Message)" }
}
function Add-File([string]$RelativePath) {
    $FullPath = Join-Path $Root $RelativePath
    if (Test-Path -LiteralPath $FullPath -PathType Leaf) {
        Add-Section "FILE: $RelativePath"
        Get-Content -LiteralPath $FullPath -Raw | Add-Content -LiteralPath $Report
    }
}

@"
FUTUREPATH AI - DEVELOPMENT HANDOVER REPORT
Generated: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz")
Repository: $Root
Computer: $env:COMPUTERNAME
Mode: READ ONLY (does not modify source code, Git state, containers or database)

IMPORTANT: Review this report for secrets or personal data before sharing it.
"@ | Set-Content -LiteralPath $Report -Encoding UTF8

Add-Command "GIT BRANCH" "git branch --show-current"
Add-Command "GIT STATUS" "git status --short --branch"
Add-Command "GIT REMOTES" "git remote -v"
Add-Command "RECENT COMMITS" "git log -12 --oneline --decorate"
Add-Command "UNTRACKED FILES" "git ls-files --others --exclude-standard"
Add-Command "UNSTAGED CHANGE SUMMARY" "git diff --stat"
Add-Command "STAGED CHANGE SUMMARY" "git diff --cached --stat"
Add-Command "CHANGED FILE NAMES" "git diff --name-only; git diff --cached --name-only"

foreach ($Folder in @("frontend", "backend", "docs", "scripts")) {
    Add-Section "FILE INVENTORY: $Folder"
    $FolderPath = Join-Path $Root $Folder
    if (Test-Path $FolderPath) {
        Get-ChildItem $FolderPath -Recurse -File -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -notmatch '[\\/](node_modules|\.next|dist|build|coverage|__pycache__|\.venv|venv|\.git)[\\/]' } |
            ForEach-Object { $_.FullName.Substring($Root.Length + 1) } |
            Add-Content -LiteralPath $Report
    }
}

foreach ($File in @(
    ".gitignore", "docker-compose.yml", "README.md",
    "frontend/package.json", "frontend/tsconfig.json",
    "frontend/next.config.ts", "frontend/next.config.js",
    "frontend/app/layout.tsx", "frontend/app/globals.css",
    "backend/requirements.txt", "backend/pyproject.toml"
)) { Add-File $File }

Add-Section "FRONTEND ROUTES"
$AppPath = Join-Path $Root "frontend/app"
if (Test-Path $AppPath) {
    Get-ChildItem $AppPath -Recurse -File -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^(page|layout|loading|error|not-found)\.(tsx|ts|jsx|js)$' } |
        ForEach-Object { $_.FullName.Substring($Root.Length + 1) } |
        Add-Content -LiteralPath $Report
}

Add-Section "BACKEND API ROUTES"
$BackendPath = Join-Path $Root "backend"
if (Test-Path $BackendPath) {
    Get-ChildItem $BackendPath -Recurse -Filter "*.py" -File -ErrorAction SilentlyContinue |
        Where-Object { $_.FullName -notmatch '[\\/](\.venv|venv|__pycache__)[\\/]' } |
        Select-String -Pattern '@(router|app)\.(get|post|put|patch|delete|options|head)\s*\(' |
        ForEach-Object { "$($_.Path.Substring($Root.Length + 1)):$($_.LineNumber) $($_.Line.Trim())" } |
        Add-Content -LiteralPath $Report
}

Add-Command "DOCKER COMPOSE STATUS" "docker compose ps"
Add-Command "DOCKER COMPOSE CONFIG VALIDATION" "docker compose config --quiet"

if ($IncludeSource) {
    foreach ($File in @(
        "frontend/app/welcome/page.tsx",
        "frontend/app/architecture/page.tsx",
        "frontend/app/architecture/architecture.css",
        "frontend/app/resume/page.tsx",
        "frontend/app/profile/page.tsx",
        "frontend/app/target-roles/page.tsx"
    )) { Add-File $File }
}

Add-Section "REPORT COMPLETE"
Add-Content -LiteralPath $Report "Generated at: $(Get-Date -Format "yyyy-MM-dd HH:mm:ss zzz")"
Add-Content -LiteralPath $Report "Source files and database were not modified."
Add-Content -LiteralPath $Report "IncludeSource switch: $([bool]$IncludeSource)"

Write-Host ""
Write-Host "FuturePath inspection completed." -ForegroundColor Green
Write-Host "Report: $Report" -ForegroundColor Cyan
Write-Host "Review the report for sensitive information before uploading it." -ForegroundColor Yellow
Write-Host ""
