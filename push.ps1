param(
  [string]$CommitMessage = "feat(geo-production): WAF diagnostics, site-grounded Q&A, real engine telemetry, vector BiDi PDFs, mobile & Cloud Run hardening"
)

# Enomai AIO OneDrive Git Sync Script

$SourceDir = "c:\Users\isaac\OneDrive\Private 2019 onwards\bd\my AI\GEO OptiQA\antigravity AIO\geo-optiqa"
$DestDir = "C:\Users\isaac\.gemini\antigravity\scratch\geo-optiqa"

Write-Host "Syncing files from OneDrive to C: drive..." -ForegroundColor Cyan

# Copy all project directories and files to destination, excluding node_modules, .git, dist, scratch, env files, debug scripts, and local DBs
robocopy "$SourceDir" "$DestDir" /E /XD node_modules .git dist scratch /XF enomai_aio.db .env .env.* *.db test_*.js test_*.mjs check_*.js inspect_*.mjs *_decode_test.js read_users_script.js
if ($LASTEXITCODE -le 7) { $global:LASTEXITCODE = 0 }

# Navigate to Git destination folder
Set-Location $DestDir

Write-Host "Staging changes and running pre-commit secret scan..." -ForegroundColor Cyan
& "C:\Program Files\Git\cmd\git.exe" add .
$stagedDiff = & "C:\Program Files\Git\cmd\git.exe" diff --cached -U0
$legacyFallback = 'geo-optiqa-secret' + '-key'
$secretPatterns = @(
  'AIza[0-9A-Za-z_-]{20,}',
  'sk-(?:proj-|ant-|live-|test-)?[0-9A-Za-z_-]{20,}',
  '(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{20,}',
  'github_pat_[0-9A-Za-z_]{20,}',
  'AKIA[0-9A-Z]{16}',
  'BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY',
  $legacyFallback
)
$addedLines = $stagedDiff | Where-Object { $_ -match '^\+[^+]' }
foreach ($pat in $secretPatterns) {
  $hit = $addedLines | Select-String -Pattern $pat -CaseSensitive:$false | Select-Object -First 1
  if ($hit) {
    Write-Host "BLOCKED: Potential secret detected in staged changes matching pattern '$pat'!" -ForegroundColor Red
    & "C:\Program Files\Git\cmd\git.exe" reset
    exit 1
  }
}

& "C:\Program Files\Git\cmd\git.exe" commit -m "$CommitMessage"
if ($LASTEXITCODE -eq 0) {
  & "C:\Program Files\Git\cmd\git.exe" push origin main
} else {
  Write-Host "No changes committed or commit failed." -ForegroundColor Yellow
}

Write-Host "Sync complete! Google Cloud Build is now building the revision." -ForegroundColor Green
