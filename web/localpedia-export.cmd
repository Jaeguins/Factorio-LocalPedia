@echo off
rem Dumps prototypes, icons and ko/en names for the LocalPedia web app. Nothing is uploaded.
setlocal DisableDelayedExpansion
chcp 65001 >nul
title LocalPedia export

set "GAME=%LOCALPEDIA_GAME%"
if not defined GAME set "GAME=%ProgramFiles(x86)%\Steam\steamapps\common\Factorio"
if not exist "%GAME%\bin\x64\factorio.exe" set /p "GAME=Factorio 설치 폴더 경로를 붙여넣고 Enter: "
set "GAME=%GAME:"=%"
set "MODS=%LOCALPEDIA_MODS%"
if not defined MODS set "MODS=%APPDATA%\Factorio\mods"
set "OUT=%LOCALPEDIA_OUT%"
if not defined OUT set "OUT=%USERPROFILE%\LocalPedia-export"
set "WORK=%OUT%\work"
set "RESULT=%OUT%\result"

if not exist "%GAME%\bin\x64\factorio.exe" set "WHY=Factorio를 찾지 못했습니다." & goto fail
if not exist "%MODS%\mod-list.json" set "WHY=모드 목록을 찾지 못했습니다. 게임을 한 번 실행하세요." & goto fail
tasklist /fi "imagename eq factorio.exe" 2>nul | find /i "factorio.exe" >nul && set "WHY=Factorio를 종료한 뒤 다시 실행하세요." && goto fail

if exist "%WORK%" rmdir /s /q "%WORK%"
if exist "%RESULT%" rmdir /s /q "%RESULT%"
mkdir "%WORK%" "%RESULT%\ko" "%RESULT%\en" || (set "WHY=출력 폴더를 만들지 못했습니다." & goto fail)
echo 모드를 임시 폴더에 복사합니다...
robocopy "%MODS%" "%WORK%\mods" /e /njh /njs /nfl /ndl /np >nul
if errorlevel 8 set "WHY=모드 복사에 실패했습니다. 디스크 여유 공간을 확인하세요." & goto fail

rem Without this the Steam build relaunches itself and drops the dump option.
set "SteamAppId=427520"
echo 몇 분 걸립니다. 게임 창이 잠시 열려도 닫지 마세요.
call :dump ko dump-data "1/4 제작법" || goto fail
call :dump ko dump-icon-sprites "2/4 아이콘" || goto fail
call :dump ko dump-prototype-locale "3/4 한국어 이름" || goto fail
call :dump en dump-prototype-locale "4/4 영어 이름" || goto fail

set "SRC=%WORK%\ko\script-output"
if not exist "%SRC%\data-raw-dump.json" set "WHY=제작법 덤프가 생성되지 않았습니다." & goto fail
if not exist "%SRC%\item" set "WHY=아이콘이 생성되지 않았습니다." & goto fail
move "%SRC%\data-raw-dump.json" "%RESULT%" >nul
for %%D in (item fluid recipe technology entity space-location quality) do if exist "%SRC%\%%D" move "%SRC%\%%D" "%RESULT%" >nul
move "%SRC%\*-locale.json" "%RESULT%\ko" >nul
move "%WORK%\en\script-output\*-locale.json" "%RESULT%\en" >nul
rmdir /s /q "%WORK%"

echo.
echo 완료. LocalPedia의 [팩 만들기 - 추출 폴더 선택]에서 아래 폴더를 고르세요.
echo   %RESULT%
if not defined LOCALPEDIA_NOPAUSE explorer "%OUT%" & pause
exit /b 0

:dump
echo [%~3] 실행 중...
set "G=%GAME:\=/%"
set "W=%WORK:\=/%"
>"%WORK%\%1.ini" echo [path]
>>"%WORK%\%1.ini" echo read-data=%G%/data
>>"%WORK%\%1.ini" echo write-data=%W%/%1
>>"%WORK%\%1.ini" echo [general]
>>"%WORK%\%1.ini" echo locale=%1
"%GAME%\bin\x64\factorio.exe" --config "%WORK%\%1.ini" --mod-directory "%WORK%\mods" --%2 >"%WORK%\%1-%2.log" 2>&1
if errorlevel 1 set "WHY=Factorio 실행에 실패했습니다. 로그: %WORK%\%1-%2.log" & exit /b 1
exit /b 0

:fail
echo.
echo 실패: %WHY%
if not defined LOCALPEDIA_NOPAUSE pause
exit /b 1
