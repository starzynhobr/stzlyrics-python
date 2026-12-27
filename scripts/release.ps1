# Packages the Python backend, then builds the app and its installer.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot
$python = "$root\backend\.venv\Scripts\python.exe"

if (-not (Test-Path $python)) { python -m venv "$root\backend\.venv" }
& $python -m pip install --quiet --disable-pip-version-check -e "$root\backend[build]"
if ($LASTEXITCODE) { throw 'Could not install the backend dependencies' }

& $python -m PyInstaller "$root\backend\run.py" --name stzlyrics-backend --onedir --console --noconfirm --clean --log-level WARN `
  --collect-submodules winsdk --collect-binaries winsdk --exclude-module tkinter `
  --distpath "$root\build\dist" --workpath "$root\build\work" --specpath "$root\build"
if ($LASTEXITCODE) { throw 'Could not package the backend' }

$target = "$root\src-tauri\backend"
if (Test-Path $target) { Remove-Item $target -Recurse -Force }
Copy-Item "$root\build\dist\stzlyrics-backend" $target -Recurse

Set-Location $root
# Installed copies only accept updates signed with this key. Without it the build works, but cannot update anyone.
$key = "$HOME\.tauri\stzlyrics.key"
if (-not $env:TAURI_SIGNING_PRIVATE_KEY -and (Test-Path $key)) { $env:TAURI_SIGNING_PRIVATE_KEY = (Get-Content $key -Raw).Trim() }
$configs = @('--config', 'src-tauri/tauri.release.json')
if ($env:TAURI_SIGNING_PRIVATE_KEY) {
  if ($null -eq $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD) { $env:TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '' }
  $configs += '--config', 'src-tauri/tauri.signed.json'
}
npx tauri build @configs
if ($LASTEXITCODE) { throw 'Could not build the app' }

$version = (Get-Content "$root\package.json" -Raw | ConvertFrom-Json).version
$installer = Get-Item "$root\src-tauri\target\release\bundle\nsis\STZLyrics_${version}_x64-setup.exe"
if ($env:TAURI_SIGNING_PRIVATE_KEY) {
  # What installed copies read to learn about this version.
  @{
    version   = $version
    pub_date  = (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')
    platforms = @{ 'windows-x86_64' = @{
        signature = (Get-Content "$installer.sig" -Raw).Trim()
        url       = "https://github.com/starzynhobr/stzlyrics-python/releases/download/v$version/$($installer.Name)"
      } }
  } | ConvertTo-Json -Depth 4 | Set-Content "$($installer.DirectoryName)\latest.json"
}
$installer | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
