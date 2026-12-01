@echo off
rem Starts the local server (minimized window) and opens the app in the default browser.
rem Close the minimized "health-note server" window to stop the server.
cd /d "%~dp0"
start "health-note server" /min python tools\serve.py 8773
timeout /t 2 /nobreak >nul
start "" "http://localhost:8773/"
