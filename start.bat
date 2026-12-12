@echo off
setlocal
title VideoGraph Dev Server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js not found.
  echo Install Node.js from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo npm not found. Reinstall Node.js with npm included.
  pause
  exit /b 1
)

echo Checking whether VideoGraph is already running...
curl.exe --silent --fail --max-time 2 http://localhost:5173/api/health | findstr /C:"keyConfigured" >nul
if not errorlevel 1 (
  echo VideoGraph is already running.
  if /i not "%BROWSER%"=="none" start "" "http://localhost:5173/"
  exit /b 0
)

if not exist "node_modules\" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

if not exist ".env" if exist ".env.example" (
  copy /Y ".env.example" ".env" >nul
  echo Created .env from .env.example.
)

echo Starting VideoGraph...
if /i not "%BROWSER%"=="none" start "" /b powershell -NoProfile -WindowStyle Hidden -Command "for ($i = 0; $i -lt 40; $i++) { & curl.exe --silent --fail --max-time 1 --output NUL 'http://localhost:5173/'; if ($LASTEXITCODE -eq 0) { Start-Process 'http://localhost:5173/'; break }; Start-Sleep -Seconds 1 }"
call npm run dev

echo.
echo VideoGraph stopped.
pause
