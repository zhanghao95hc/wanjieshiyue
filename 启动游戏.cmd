@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 20.19 或以上版本，再启动游戏。
  pause
  exit /b 1
)
node scripts\launch.cjs
if errorlevel 1 pause
