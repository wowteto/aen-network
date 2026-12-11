param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [string]$Tag = "v5.1.0",
  [string]$Title = "AEN 5.1.0 — Node App + Android App"
)

$ErrorActionPreference = "Stop"
if (-not $env:GITHUB_TOKEN) {
  throw "GITHUB_TOKEN is required. Set a fine-grained token with Contents:write for $Repo."
}

$headers = @{
  Authorization = "Bearer $($env:GITHUB_TOKEN)"
  Accept = "application/vnd.github+json"
  "X-GitHub-Api-Version" = "2022-11-28"
}
$api = "https://api.github.com/repos/$Repo"

# 1) Push source and tag. This requires the repo to exist.
$remotes = git remote
if ($remotes -notcontains "origin") {
  git remote add origin "https://github.com/$Repo.git"
}
cmd /c "git push -u origin HEAD 2>NUL" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "git push failed" }
if (-not (git tag -l $Tag)) {
  git -c user.email=dev@aen.local -c user.name="AEN" tag -a $Tag -m "AEN 5.1.0"
}
cmd /c "git push origin $Tag --force 2>NUL" | Out-Null
if ($LASTEXITCODE -ne 0) { throw "git tag push failed" }

# 2) Create (or reuse) a release.
$release = $null
try {
  $release = Invoke-RestMethod -Uri "$api/releases/tags/$Tag" -Headers $headers -Method Get
} catch {
  $body = @{
    tag_name = $Tag
    name = $Title
    draft = $false
    prerelease = $true
    body = @"
AEN 5.1.0 testnet/candidate artifacts.

**Node app (Windows x64)**
- ``AEN-Node-Setup-5.1.0.exe`` — per-user installer, Start Menu shortcut, preserves data on uninstall.
- ``aen-node-app-5.1.0-win-x64.zip`` — portable app with a bundled Node runtime.
- Dashboard: localhost:9310. Join an operator network from a genesis + peers package in the dashboard.

**Android app**
- ``AEN-Mobile-5.1.0.apk`` — signed sideload build (Android 7+), WebView shell for /m plus an
  opt-in Level 1 mobile citizen node (off by default, explicit consent, foreground notification).
- Signing certificate SHA-256: ``33f046de9c567f5e1f7927fbf0ffe531f823591ef853ac523593d588974f74a2``.

**Chain evidence**
- First-block certificate for ``aen-mainnet-candidate-1`` (3/3 validator signatures, block #1).

No token, no mining, no staking reward, no funds, no custody. Sandbox/testnet only.
Verify ``SHA256SUMS.txt`` before running. Windows installer is unsigned.
"@
  } | ConvertTo-Json
  $release = Invoke-RestMethod -Uri "$api/releases" -Headers $headers -Method Post -Body $body -ContentType "application/json"
}

# 3) Upload release assets.
$files = @(
  Get-ChildItem "$PSScriptRoot\..\release" -File | Where-Object {
    $_.Name -match "^AEN-Node-Setup-|^aen-node-app-|^AEN-Mobile-|^SHA256SUMS.txt"
  }
  Get-ChildItem "$PSScriptRoot\..\apps\chain\deployments\mainnet-candidate" -File | Where-Object {
    $_.Name -match "^first-block-certificate\.(json|md)$"
  }
)
foreach ($file in $files) {
  $uploadUrl = "https://uploads.github.com/repos/$Repo/releases/$($release.id)/assets?name=$([uri]::EscapeDataString($file.Name))"
  Invoke-RestMethod -Uri $uploadUrl -Headers (@{
    Authorization = "Bearer $($env:GITHUB_TOKEN)"
    Accept = "application/vnd.github+json"
    "X-GitHub-Api-Version" = "2022-11-28"
    "Content-Type" = "application/octet-stream"
  }) -Method Post -InFile $file.FullName | Out-Null
  Write-Host "uploaded $($file.Name)"
}

Write-Host "Release: https://github.com/$Repo/releases/tag/$Tag"
