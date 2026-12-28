@echo off
cd /d "%~dp0"
python live.py
if errorlevel 1 pause
