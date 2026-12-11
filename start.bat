@echo off
cd /d "%~dp0"
start "ECHO PROTOCOL server" powershell -ExecutionPolicy Bypass -File serve.ps1
timeout /t 2 /nobreak >nul
start "" http://localhost:8765/
