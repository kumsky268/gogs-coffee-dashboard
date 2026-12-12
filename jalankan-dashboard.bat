@echo off
title Dashboard Review Google Maps Real-Time - Gogs Coffee
set "PATH=C:\Program Files\nodejs;%PATH%"
cd /d "%~dp0"
echo ============================================================
echo   Gogs Coffee - Dashboard Review Google Maps Real-Time
echo   Backend  : http://localhost:3001
echo   Frontend : http://localhost:5173
echo ============================================================
npm.cmd run dev
pause
