@echo off
chcp 65001 >nul
title DM ERP NAS
cd /d "%~dp0"
node scripts\nas-package.mjs
echo.
pause
