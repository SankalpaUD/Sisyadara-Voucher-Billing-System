@echo off
title Thushara POS Server
cd /d "%~dp0"
rem Stop any older POS server still running on port 5000 so the latest code is used
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5000 " ^| findstr LISTENING') do taskkill /F /PID %%p >nul 2>&1
if not exist "client\dist\index.html" (
  echo Building client for the first time...
  call npm run build
)
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:5000"
echo Thushara POS running at http://localhost:5000  (close this window to stop)
node server\server.js
pause
