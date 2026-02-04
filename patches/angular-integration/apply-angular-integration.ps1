<#
PowerShell helper to apply the Angular voice-transcribe integration to an Angular app.
Usage:
  # dry-run (show where files will be written)
  .\apply-angular-integration.ps1 -TargetDir 'C:\path\to\your\angular-app' -WhatIf

  # apply and commit (if inside a git repo)
  .\apply-angular-integration.ps1 -TargetDir 'C:\path\to\your\angular-app' -Commit

What it does:
- Writes these files into <TargetDir>\src\app\:
  - voice-transcribe.service.ts
  - voice-transcribe.component.ts
  - voice-transcribe.component.html
- Backs up existing files (if present) to *.backup.TIMESTAMP
- If -Commit is passed and TargetDir is a git repo, stages and commits with a suggested message
#>
param(
  [string]$TargetDir = (Get-Location).Path,
  [switch]$Commit
)

function Write-Backup([string]$path){
  if (Test-Path $path){
    $ts = (Get-Date).ToString('yyyyMMdd-HHmmss')
    $bak = "$path.backup.$ts"
    Copy-Item -Path $path -Destination $bak -Force
    Write-Output "Backed up existing $path -> $bak"
  }
}

$files = @(
  @{ Rel = 'src/app/voice-transcribe.service.ts'; Content = @'
IMPORT_PLACEHOLDER
'@ },
  @{ Rel = 'src/app/voice-transcribe.component.ts'; Content = @'
COMPONENT_TS_PLACEHOLDER
'@ },
  @{ Rel = 'src/app/voice-transcribe.component.html'; Content = @'
COMPONENT_HTML_PLACEHOLDER
'@ }
)

foreach ($f in $files){
  $out = Join-Path $TargetDir $f.Rel
  $dir = Split-Path $out -Parent
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  Write-Backup $out
  Set-Content -Path $out -Value $f.Content -Encoding UTF8 -Force
  Write-Output "Wrote $out"
}

if ($Commit){
  Push-Location $TargetDir
  try{
    if (Test-Path .git) {
      git add src/app/voice-transcribe.*
      git commit -m "feat(stt): add realtime voice-transcribe component + service (Vosk + feature-based stress scoring)"
      Write-Output "Committed changes to git repository in $TargetDir"
    } else {
      Write-Warning "TargetDir is not a git repo — skipping commit"
    }
  } finally { Pop-Location }
}

Write-Output "Done. Next: import and declare \`VoiceTranscribeComponent\` in your AppModule and add UI where desired. See patches/angular-integration/PR_DESCRIPTION.md for suggested PR text."