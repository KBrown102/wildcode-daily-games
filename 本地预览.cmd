@echo off
cd /d "%~dp0"
python tools\serve.py
echo.
echo Server stopped. Press any key to close.
pause >nul
