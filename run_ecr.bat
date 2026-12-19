@echo off
setlocal EnableExtensions
chcp 65001 >nul
rem ECR-OPT: the one launcher. Double-click it, or run:  run_ecr.bat <command>
rem Unofficial student research prototype. Public real data only.
set "ROOT=%~dp0"
set "AGENT=%~dp0agent"
set "VENV=%AGENT%\.venv"
set "PY=%VENV%\Scripts\python.exe"
set "CMD=%~1"
if "%CMD%"=="" set "CMD=all"
if /i "%CMD%"=="help" goto menu
if /i "%CMD%"=="all" goto all
if /i "%CMD%"=="serve" goto serve
if /i "%CMD%"=="setup" goto setup
if /i "%CMD%"=="realbase" goto realbase
if /i "%CMD%"=="test" goto test
if /i "%CMD%"=="init" goto init
if /i "%CMD%"=="weather" goto weather
if /i "%CMD%"=="fetchdata" goto fetchdata
if /i "%CMD%"=="import-template" goto imptpl
if /i "%CMD%"=="import-failures" goto impfail
if /i "%CMD%"=="import-depot" goto impdep
if /i "%CMD%"=="import-wheels" goto impwh
echo Unknown command "%CMD%".
goto menu

:menu
echo.
echo  ECR-OPT (unofficial research prototype, public real data only)
echo    run_ecr.bat                 start everything: setup, data file, dashboard in your browser
echo    run_ecr.bat serve           dashboard server only  http://localhost:3000/ecr/
echo    run_ecr.bat realbase        rebuild ecr\data\real_base.json from agent\data\real\datameet
echo    run_ecr.bat test            ruff + pytest + node tests
echo    run_ecr.bat init            create agent\.env with a generated secret and salt
echo    run_ecr.bat import-template write blank CSV templates to docs\templates
echo    run_ecr.bat import-failures FILE.csv    summarise your failure records (local only)
echo    run_ecr.bat import-depot FILE.csv       depot visit durations and planner replay
echo    run_ecr.bat import-wheels FILE.csv      wheel wear rates
echo    run_ecr.bat fetchdata       download OSM track, airport visibility and weather history, refit the fog model (long, optional)
echo    run_ecr.bat weather         download 2015-2025 ERA5 weather history only
echo    run_ecr.bat setup           create the Python environment only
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
if not exist "%PY%" ( %PYEXE% -m venv "%VENV%" || exit /b 1 )
set "NEWH="
for /f "skip=1 delims=" %%H in ('certutil -hashfile "%AGENT%\requirements.txt" SHA256') do if not defined NEWH set "NEWH=%%H"
set "OLDH="
if exist "%VENV%\req.hash" set /p OLDH=<"%VENV%\req.hash"
if /i "%NEWH%"=="%OLDH%" ( echo Packages already up to date. & exit /b 0 )
echo Installing packages (first run takes a few minutes)...
"%PY%" -m pip install -q -r "%AGENT%\requirements.txt" || exit /b 1
>"%VENV%\req.hash" echo %NEWH%
echo Setup complete.
exit /b 0

:realbase
call :setup || exit /b 1
if not exist "%AGENT%\data\real\datameet\trains.json" (
  echo Missing agent\data\real\datameet. Get stations.json, trains.json and schedules.json from https://github.com/datameet/railways
  exit /b 1
)
pushd "%AGENT%"
"%PY%" -m ecr_agent realbase
set "RC=%errorlevel%"
popd
exit /b %RC%

:serve
where node >nul 2>&1 || ( echo Node.js was not found. Install it from nodejs.org. & exit /b 1 )
node "%ROOT%scripts\ecr-dev-server.js" 3000
exit /b %errorlevel%

:init
call :setup || exit /b 1
pushd "%AGENT%"
"%PY%" -m ecr_agent init
set "RC=%errorlevel%"
popd
exit /b %RC%

:fetchdata
call :setup || exit /b 1
echo This downloads about 200 MB and takes 20-40 minutes. Sources: Overpass/OpenStreetMap, Iowa Mesonet METAR, Open-Meteo.
"%PY%" "%ROOT%scripts\fetch_osm_rail.py" || exit /b 1
if not exist "%AGENT%\data\real\weather\era5_ecr_hourly.parquet" "%PY%" "%ROOT%scripts\fetch_weather.py"
"%PY%" "%ROOT%scripts\fetch_visibility.py" || exit /b 1
if not exist "%AGENT%\data\real\hf_delays" "%PY%" -m pip install -q huggingface_hub && "%PY%" "%ROOT%scripts\fetch_hf_delays.py"
pushd "%AGENT%"
"%PY%" -m ecr_agent fogcheck
"%PY%" -m ecr_agent fogmodel
"%PY%" -m ecr_agent realbase
if exist data\real\rstgcn\x "%PY%" -m ecr_agent india
"%PY%" -m ecr_agent terrain
if exist data\real\hf_delays "%PY%" -m ecr_agent hfdelays
if exist data\real\hf_delays "%PY%" -m ecr_agent congestion
"%PY%" -m ecr_agent accidents
popd
exit /b 0

:weather
call :setup || exit /b 1
"%PY%" "%ROOT%scripts\fetch_weather.py"
exit /b %errorlevel%

:imptpl
call :setup || exit /b 1
pushd "%AGENT%"
"%PY%" -m ecr_agent import-template
popd
exit /b 0

:impfail
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-failures "C:\path\failures.csv" & exit /b 1 )
pushd "%AGENT%"
"%PY%" -m ecr_agent import-failures --file "%~2"
set "RC=%errorlevel%"
popd
exit /b %RC%

:impdep
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-depot "C:\path\depot_visits.csv" & exit /b 1 )
pushd "%AGENT%"
"%PY%" -m ecr_agent import-depot --file "%~2"
set "RC=%errorlevel%"
popd
exit /b %RC%

:impwh
call :setup || exit /b 1
if "%~2"=="" ( echo Usage: run_ecr.bat import-wheels "C:\path\wheels.csv" & exit /b 1 )
pushd "%AGENT%"
"%PY%" -m ecr_agent import-wheels --file "%~2"
set "RC=%errorlevel%"
popd
exit /b %RC%

:test
call :setup || exit /b 1
pushd "%AGENT%"
"%PY%" -m ruff check . || ( popd & exit /b 1 )
"%PY%" -m pytest -q tests || ( popd & exit /b 1 )
popd
node --test "%ROOT%scripts\ecr-api.test.js" "%ROOT%scripts\ecr-adhesion.test.mjs" "%ROOT%scripts\ecr-live.test.js" "%ROOT%scripts\ecr-ntes.test.js"
exit /b %errorlevel%

:all
call :setup || ( pause & exit /b 1 )
if exist "%AGENT%\data\real\datameet\trains.json" ( call :realbase ) else ( echo Using the committed ecr\data\real_base.json )
where node >nul 2>&1 || ( echo Node.js was not found. Install it from nodejs.org. & pause & exit /b 1 )
start "ECR-OPT server (close this window to stop)" cmd /c ""%~f0" serve"
timeout /t 3 >nul
start "" "http://localhost:3000/ecr/"
exit /b 0
