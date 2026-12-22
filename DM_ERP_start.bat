@echo off
chcp 65001 >nul
title DM ERP
cd /d "%~dp0"
call npm run -s erp
echo.
pause
