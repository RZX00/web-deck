# web-deck skill installer (Windows PowerShell)
# Usage: irm https://raw.githubusercontent.com/RZX00/web-deck/main/install.ps1 | iex
$ErrorActionPreference = "Stop"

$repo = "https://codeload.github.com/RZX00/web-deck/tar.gz/refs/heads/main"
$tmp = Join-Path $env:TEMP ("web-deck-" + [guid]::NewGuid().ToString("n"))
New-Item -ItemType Directory -Path $tmp | Out-Null

try {
  Write-Host "Downloading web-deck..."
  $archive = Join-Path $tmp "src.tgz"
  Invoke-WebRequest -Uri $repo -OutFile $archive
  tar -xzf $archive -C $tmp
  $src = Get-ChildItem -Path $tmp -Directory | Where-Object { $_.Name -like "web-deck-*" } | Select-Object -First 1
  if (-not $src) { throw "web-deck: archive did not contain the repository." }

  $skillSrc = Join-Path $src.FullName "skills\web-deck"
  if (-not (Test-Path (Join-Path $skillSrc "SKILL.md"))) {
    throw "web-deck: archive did not contain skills/web-deck/SKILL.md."
  }

  $skillTargets = @(
    (Join-Path $env:USERPROFILE ".claude\skills\web-deck"),
    (Join-Path $env:USERPROFILE ".agents\skills\web-deck"),
    (Join-Path $env:USERPROFILE ".cursor\skills\web-deck"),
    (Join-Path $env:USERPROFILE ".gemini\config\skills\web-deck")
  )

  Write-Host "Installing the web-deck skill..."
  foreach ($dir in $skillTargets) {
    if (Test-Path $dir) { Remove-Item -Recurse -Force $dir }
    New-Item -ItemType Directory -Path (Split-Path $dir) -Force | Out-Null
    Copy-Item -Recurse $skillSrc $dir
    Write-Host "  skill -> $dir"
  }
} finally {
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
}

Write-Host "Done. Start a new session (or run /reload-skills in Claude Code), copy resources/starter-engine/ into your deck workspace, and run npm install."
