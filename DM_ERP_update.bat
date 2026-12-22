@echo off
(
chcp 65001 >nul
title DM ERP UPDATE
cd /d "%~dp0"
call node scripts\update.mjs
echo.
pause
exit /b
)
