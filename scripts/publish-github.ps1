param(
  [Parameter(Mandatory = $true)][string]$Repo,
  [string]$Tag = "v5.1.0-node",
  [string]$Title = "AEN Node 5.1.0"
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

# 1) Push source if a remote is not configured. This requires the repo to exist.
$remotes = git remote
if ($remotes -notcontains "origin") {
  git remote add origin "https://github.com/$Repo.git"
}
git push -u origin HEAD
git push origin $Tag 2>$null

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
AEN Node app — coinless notary node with a local dashboard.

- Portable ZIP includes the Node runtime.
- Windows Setup.exe installs per-user and preserves data on uninstall.
- No token, no funds, no custody. Candidate/testnet only.
- Verify SHA256SUMS.txt before running. Unsigned build.
"@
  } | ConvertTo-Json
  $release = Invoke-RestMethod -Uri "$api/releases" -Headers $headers -Method Post -Body $body -ContentType "application/json"
}

# 3) Upload release assets.
$files = Get-ChildItem "$PSScriptRoot\..\release" -File | Where-Object {
  $_.Name -match "^AEN-Node-Setup-|^aen-node-app-|^SHA256SUMS.txt"
}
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
