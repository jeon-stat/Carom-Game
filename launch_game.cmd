@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run setup_game.cmd once before launching the game.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" launch_game.py
if errorlevel 1 pause
