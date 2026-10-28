@echo off
rem Double-click to see feedback stats from the live database (read-only)
chcp 65001 >nul
cd /d "%~dp0.."
node tools\feedback-stats.mjs
echo.
pause
