@echo off
setlocal
cd /d "%~dp0"

if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" main.py
    exit /b %errorlevel%
)

where py >nul 2>nul
if %errorlevel% equ 0 (
    py -3.12 main.py
    exit /b %errorlevel%
)

where python >nul 2>nul
if %errorlevel% equ 0 (
    python main.py
    exit /b %errorlevel%
)

echo Python was not found.
echo Create a virtual environment with Python 3.12 and install requirements.txt first.
pause
