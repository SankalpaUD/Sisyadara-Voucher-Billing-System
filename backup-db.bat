@echo off
cd /d "%~dp0"
call npm run backup
if errorlevel 1 (echo Backup FAILED) else (echo Backup complete - see the backups folder)
pause
