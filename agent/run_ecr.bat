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
if /i "%CMD%"=="realbase" goto realbase
if /i "%CMD%"=="weather" goto weather
if /i "%CMD%"=="import-failures" goto impfail
if /i "%CMD%"=="import-template" goto imptpl
if /i "%CMD%"=="import-depot" goto impdep
if /i "%CMD%"=="import-wheels" goto impwh
if /i "%CMD%"=="serve" goto serve
if /i "%CMD%"=="run" goto run
if /i "%CMD%"=="test" goto test
if /i "%CMD%"=="all" goto all
echo Unknown command "%CMD%". Use: setup realbase serve test all import-template import-failures import-depot import-wheels (dev only: init doctor run export weather)
exit /b 1

:menu
echo.
echo  ECR-OPT (unofficial research prototype, public real data only)
echo    run_ecr.bat all       - setup, build real data file, start dashboard and open it
echo    run_ecr.bat realbase  - rebuild ecr\data\real_base.json from the datameet files in agent\data\real
echo    run_ecr.bat serve     - local dashboard server on http://localhost:3000/ecr/
echo    run_ecr.bat test      - ruff + pytest + node tests
echo    run_ecr.bat import-template          - write the three CSV templates to docs\templates
echo    run_ecr.bat import-depot FILE.csv    - depot visits: durations and planner replay
echo    run_ecr.bat import-wheels FILE.csv   - wheel measurements: wear rates
echo    run_ecr.bat import-failures FILE.csv - summarise your real failures export (local only)
echo    run_ecr.bat setup     - create .venv and install packages
echo  Developer tools (simulated data, not shown on the dashboard):
echo    init, doctor, run, export
echo    weather               - download 2015-2025 ERA5 history for ECR stations (large, optional)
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

:realbase
call :setup || exit /b 1
if not exist "%~dp0data\real\datameet\trains.json" (
  echo Missing agent\data\real\datameet. Download stations.json, trains.json and schedules.json from https://github.com/datameet/railways into agent\data\real\datameet
  exit /b 1
)
"%VENV%\Scripts\python.exe" -m ecr_agent realbase
exit /b %errorlevel%

:impfail
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-failures "C:\path\to\failures.csv" & exit /b 1 )
"%VENV%\Scripts\python.exe" -m ecr_agent import-failures --file "%~2"
exit /b %errorlevel%

:impdep
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-depot "C:\path\to\depot_visits.csv" & exit /b 1 )
"%VENV%\Scripts\python.exe" -m ecr_agent import-depot --file "%~2"
exit /b %errorlevel%

:impwh
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-wheels "C:\path\to\wheel_measurements.csv" & exit /b 1 )
"%VENV%\Scripts\python.exe" -m ecr_agent import-wheels --file "%~2"
exit /b %errorlevel%

:imptpl
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ecr_agent import-template
exit /b %errorlevel%

:weather
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" "%~dp0..\scripts\fetch_weather.py"
exit /b %errorlevel%

:test
call :setup || exit /b 1
"%VENV%\Scripts\python.exe" -m ruff check "%~dp0." || exit /b 1
"%VENV%\Scripts\python.exe" -m pytest -q "%~dp0tests" || exit /b 1
node --test "%~dp0..\scripts\ecr-api.test.js" "%~dp0..\scripts\ecr-adhesion.test.mjs"
exit /b %errorlevel%

:all
call :setup || exit /b 1
if exist "%~dp0data\real\datameet\trains.json" ( call :realbase ) else ( echo Using the committed ecr\data\real_base.json )
start "ECR-OPT dev server" cmd /c ""%~dp0run_ecr.bat" serve"
timeout /t 3 >nul
start "" "http://localhost:3000/ecr/"
exit /b 0
