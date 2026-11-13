param(
  [string]$CommitMessage = "feat(geo-production): WAF diagnostics, site-grounded Q&A, real engine telemetry, vector BiDi PDFs, mobile & Cloud Run hardening"
)

# Enomai AIO OneDrive Git Sync Script

$SourceDir = "c:\Users\isaac\OneDrive\Private 2019 onwards\bd\my AI\GEO OptiQA\antigravity AIO\geo-optiqa"
$DestDir = "C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa"

Write-Host "Syncing files from OneDrive to C: drive..." -ForegroundColor Cyan

# Copy all project directories and files to destination, excluding node_modules, .git, dist, env files, and local DBs
robocopy "$SourceDir" "$DestDir" /E /XD node_modules .git dist /XF enomai_aio.db .env .env.* *.db
if ($LASTEXITCODE -le 7) { $global:LASTEXITCODE = 0 }

# Navigate to Git destination folder
Set-Location $DestDir

Write-Host "Triggering Git commit and push..." -ForegroundColor Cyan
& "C:\Program Files\Git\cmd\git.exe" add .
& "C:\Program Files\Git\cmd\git.exe" commit -m "$CommitMessage"
if ($LASTEXITCODE -eq 0) {
  & "C:\Program Files\Git\cmd\git.exe" push origin main
} else {
  Write-Host "No changes committed or commit failed." -ForegroundColor Yellow
}

Write-Host "Sync complete! Google Cloud Build is now building the revision." -ForegroundColor Green
