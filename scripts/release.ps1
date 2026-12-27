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
npx tauri build --config src-tauri/tauri.release.json
if ($LASTEXITCODE) { throw 'Could not build the app' }
Get-ChildItem "$root\src-tauri\target\release\bundle\nsis\*.exe" | Select-Object Name, @{ n = 'MB'; e = { [math]::Round($_.Length / 1MB, 1) } }
