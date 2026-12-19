@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"
set "PYEXE="
set "VENV=%~dp0.venv"
set "CMD=%~1"
if "%CMD%"=="" goto menu
if /i "%CMD%"=="setup" goto setup
if /i "%CMD%"=="init" goto init
if /i "%CMD%"=="doctor" goto doctor
if /i "%CMD%"=="export" goto export
if /i "%CMD%"=="serve" goto serve
if /i "%CMD%"=="run" goto run
if /i "%CMD%"=="test" goto test
if /i "%CMD%"=="all" goto all
echo Unknown command "%CMD%". Use: setup init doctor serve run export test all
exit /b 1

:menu
echo.
echo  ECR-OPT agent (unofficial research prototype, simulated data)
echo    run_ecr.bat setup   - create .venv and install packages
echo    run_ecr.bat init    - create .env with a generated secret and salt
echo    run_ecr.bat doctor  - check everything
echo    run_ecr.bat serve   - local dashboard server on http://localhost:3000/ecr/
echo    run_ecr.bat run     - push simulated snapshots every cycle (Ctrl+C stops)
echo    run_ecr.bat export  - rewrite demo data files for the dashboard
echo    run_ecr.bat test    - ruff + pytest + API tests
echo    run_ecr.bat all     - setup, init, doctor, server, dashboard and agent
exit /b 0

:findpy
set "PYEXE="
py -3.12 -c "import sys" >nul 2>&1 && set "PYEXE=py -3.12"
if not defined PYEXE py -3.11 -c "import sys" >nul 2>&1 && set "PYEXE=py -3.11"
if not defined PYEXE (
  echo Python 3.11 or 3.12 was not found. Install it from python.org and tick "Add to PATH".
  exit /b 1
)
exit /b 0

:setup
call :findpy || exit /b 1
if not exist "%VENV%\Scripts\python.exe" ( %PYEXE% -m venv "%VENV%" || exit /b 1 )
set "NEWH="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%~dp0requirements.txt" SHA256') do if not defined NEWH set "NEWH=%%H"
set "OLDH="
if exist "%VENV%\req.hash" set /p OLDH=<"%VENV%\req.hash"
if /i "%NEWH%"=="%OLDH%" ( echo Packages already up to date. & exit /b 0 )
"%VENV%\Scripts\python.exe" -m pip install -q -r "%~dp0requirements.txt" || exit /b 1
>"%VENV%\req.hash" echo %NEWH%
echo Setup complete.
exit /b 0

:init
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ecr_agent init
exit /b %errorlevel%

:doctor
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ecr_agent doctor
exit /b %errorlevel%

:export
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ecr_agent export
exit /b %errorlevel%

:serve
where node >nul 2>&1 || ( echo Node.js was not found. Install it from nodejs.org. & exit /b 1 )
node "%~dp0..\scripts\ecr-dev-server.js" 3000
exit /b %errorlevel%

:run
call :setup || exit /b 1
set "N=0"
:runloop
"%VENV%\Scripts\python.exe" -m ecr_agent run
set /a N+=1
if %N% GEQ 5 ( echo Agent stopped 5 times; not restarting. & exit /b 1 )
echo Agent exited; restarting in 10 s (%N% of 5)...
timeout /t 10 >nul
goto runloop

:test
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ruff check "%~dp0." || exit /b 1
"%VENV%\Scripts\python.exe" -m pytest -q "%~dp0tests" || exit /b 1
node --test "%~dp0..\scripts\ecr-api.test.js"
exit /b %errorlevel%

:all
call :init || exit /b 1
call :doctor || exit /b 1
start "ECR-OPT dev server" cmd /c ""%~dp0run_ecr.bat" serve"
timeout /t 3 >nul
start "" "http://localhost:3000/ecr/"
goto run
