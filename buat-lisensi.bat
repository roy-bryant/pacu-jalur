@echo off
rem Ketuk dua kali untuk membuat link lisensi Pacu Perahu Pro.
cd /d "%~dp0"
chcp 65001 >nul
node scripts\lisensi.mjs
echo.
pause
