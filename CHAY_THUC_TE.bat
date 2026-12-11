@echo off
chcp 65001 >nul
cd /d "%~dp0backend"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Tai ban LTS moi nhat tai https://nodejs.org roi chay lai tep nay.
  pause
  exit /b 1
)
node --disable-warning=ExperimentalWarning scripts\run.js local
pause
