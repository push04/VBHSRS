@echo off
cd /d "%~dp0.."
call agent\run_ecr.bat test
