# Enomai AIO OneDrive Git Sync Script

$SourceDir = "c:\Users\isaac\OneDrive\Private 2019 onwards\bd\my AI\GEO OptiQA\antigravity AIO\geo-optiqa"
$DestDir = "C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa"

Write-Host "Syncing files from OneDrive to C: drive..." -ForegroundColor Cyan

# Copy all project directories and files to destination, excluding node_modules, .git, and local DBs
robocopy "$SourceDir" "$DestDir" /E /XD node_modules .git dist /XF enomai_aio.db
if ($LASTEXITCODE -le 7) { $global:LASTEXITCODE = 0 }

# Navigate to Git destination folder
cd $DestDir

# Run Git status to ensure it is configured
Write-Host "Triggering Git commit and push..." -ForegroundColor Cyan
& "C:\Program Files\Git\cmd\git.exe" add .
& "C:\Program Files\Git\cmd\git.exe" commit -m "fix(geo-journey): prevent false unreachability on WAF/bot-protected sites, add modern browser headers and Knowledge Graph fallback"
& "C:\Program Files\Git\cmd\git.exe" push origin main --force

Write-Host "Sync complete! Google Cloud Build is now building the revision." -ForegroundColor Green
