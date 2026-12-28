@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "entry=live.py"
if /i "%~1"=="pwa" set "entry=pwa.py"

rem Skip the Windows Store shortcut when Python is not installed.
for /f "delims=" %%P in ('where.exe python.exe 2^>nul ^| findstr.exe /i /v /e /l /c:"WindowsApps\python.exe"') do (
    "%%P" -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
    if not errorlevel 1 (
        set "runtime=%%P"
        goto python
    )
)

py -3 -c "import sys; sys.exit(sys.version_info < (3,11))" >nul 2>&1
if not errorlevel 1 goto launcher

echo.
echo Factorio LocalPedia 실행에는 Python 3.11 이상이 필요합니다.
echo Python이 없거나 버전이 낮거나 실행 경로를 찾을 수 없습니다.
echo.
echo 공식 다운로드 페이지에서 Windows용 Python 3.11 이상을 설치하세요.
echo 설치 중 Add Python to PATH 옵션이 보이면 체크하세요.
echo https://www.python.org/downloads/windows/
echo.
choice /c YN /m "공식 다운로드 페이지를 열까요?"
if errorlevel 2 goto done
if errorlevel 1 start "" "https://www.python.org/downloads/windows/"
:done
echo 설치 후 이 창을 닫고 실행 파일을 다시 실행하세요.
pause
exit /b 1

:launcher
py -3 "%entry%"
goto finish

:python
"%runtime%" "%entry%"

:finish
if not errorlevel 1 exit /b 0
pause
exit /b 1
