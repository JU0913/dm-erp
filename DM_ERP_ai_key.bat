@echo off
chcp 65001 >nul
title DM ERP AI
cd /d "%~dp0"
node scripts\ai-key.mjs
echo.
pause
