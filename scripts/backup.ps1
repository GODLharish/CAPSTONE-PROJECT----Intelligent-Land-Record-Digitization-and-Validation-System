# ==============================================================================
# Bhu Khata Automated Local Windows Backup Script (PowerShell)
# ==============================================================================

param (
    [string]$BackupDir = ".\backups"
)

$ErrorActionPreference = "Stop"
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$archiveName = "bhukhata_backup_$timestamp.zip"

if (-not (Test-Path $BackupDir)) {
    New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

Write-Host "[$timestamp] Starting Bhu Khata local backup..." -ForegroundColor Cyan

$tempDir = Join-Path $env:TEMP "bhukhata_backup_$timestamp"
New-Item -ItemType Directory -Path $tempDir | Out-Null

try {
    # 1. Copy SQLite database if exists
    $dbPath = ".\Backend\bhulekh.db"
    if (Test-Path $dbPath) {
        Copy-Item -Path $dbPath -Destination (Join-Path $tempDir "bhulekh.db")
        Write-Host "Backing up SQLite database..." -ForegroundColor Green
    }

    # 2. Copy uploaded images if exists
    $uploadPath = ".\Backend\uploaded_images"
    if (Test-Path $uploadPath) {
        Copy-Item -Path $uploadPath -Destination (Join-Path $tempDir "uploaded_images") -Recurse
        Write-Host "Backing up uploaded documents..." -ForegroundColor Green
    }

    # 3. Create zip archive
    $zipDestination = Join-Path $BackupDir $archiveName
    Compress-Archive -Path "$tempDir\*" -DestinationPath $zipDestination
    Write-Host "Backup created successfully at: $zipDestination" -ForegroundColor Green
}
finally {
    Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
}
