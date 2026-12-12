@echo off
setlocal
cd /d "%~dp0"
title League Build Lab
echo.
echo ======================================
echo     LEAGUE BUILD LAB - patch 26.24
echo ======================================
echo.
set PORT=8000
set PY=
where py >nul 2>&1 && set PY=py -3
if not defined PY (where python >nul 2>&1 && set PY=python)
if not defined PY (
  echo Python was not found, so the offline single-file demo will open instead.
  echo Install Python from https://www.python.org to get the installable app.
  start "" "%~dp0Standalone_Demo.html"
  pause
  exit /b 0
)
echo Starting the app at http://localhost:%PORT%
echo Keep this window open while you use it. Close it to stop the app.
echo Tip: in Chrome or Edge, use the install icon in the address bar to add it as an app.
echo.
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://localhost:%PORT%/index.html"
%PY% -m http.server %PORT% --bind 127.0.0.1
echo.
echo The server stopped. If port %PORT% was busy, close the other program using it and try again.
pause
