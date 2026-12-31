@echo off
rem Opens STZLyrics straight from the code. Screens update as you save; the shell only compiles when its Rust changes.
setlocal
cd /d "%~dp0"
title STZLyrics (dev)

if not exist node_modules call npm install || goto failed
if not exist backend\.venv\Scripts\python.exe (
  python -m venv backend\.venv || goto failed
  backend\.venv\Scripts\python -m pip install -e "backend[dev]" || goto failed
)

rem Only one copy runs at a time, installed or not.
taskkill /im stzlyrics.exe /t /f >nul 2>&1
ping -n 2 127.0.0.1 >nul

call npm run dev
exit /b

:failed
echo.
echo Could not prepare the project. Node 22+, Python 3.10+ and Rust are required.
pause
exit /b 1
