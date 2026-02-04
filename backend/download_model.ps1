# Downloads the small Vosk English model into ./models
$dest = Join-Path $PSScriptRoot 'models'
if (-not (Test-Path $dest)) { New-Item -ItemType Directory -Path $dest | Out-Null }
$zip = Join-Path $dest 'vosk-small.zip'
$uri = 'https://alphacephei.com/vosk/models/vosk-model-small-en-us-0.15.zip'
Invoke-WebRequest -Uri $uri -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $dest
Remove-Item $zip
Write-Output "Model downloaded to: $dest\vosk-model-small-en-us-0.15"