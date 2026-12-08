@echo off
setlocal
cd /d "%~dp0"
python -c "import sys; assert (3,10) <= sys.version_info[:2] < (3,14), 'Python 3.10 through 3.13 is required'"
if errorlevel 1 goto failed
if not exist ".venv\Scripts\python.exe" python -m venv .venv
if errorlevel 1 goto failed
".venv\Scripts\python.exe" -m pip install -r backend\physics_server\requirements.txt
if errorlevel 1 goto failed
echo Setup complete. Open launch_game.cmd to play.
pause
exit /b 0
:failed
echo Setup failed. Read the error above; the game was not started.
pause
exit /b 1
