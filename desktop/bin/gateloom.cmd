@echo off
REM GateLoom CLI & TUI launcher (Windows)
setlocal
set "APP_RES=%~dp0.."
set "CLI_ENTRY=%APP_RES%\server\dist\src\cli\index.js"
set "GATELOOM_ALLOW_LOCAL_PATHS=1"

if "%~1"=="gui" (
  shift
  start "" "%APP_RES%\..\GateLoom.exe"
  exit /b 0
)

where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node "%CLI_ENTRY%" %*
  exit /b %ERRORLEVEL%
)

set "ELECTRON_RUN_AS_NODE=1"
"%APP_RES%\..\GateLoom.exe" "%CLI_ENTRY%" %*
exit /b %ERRORLEVEL%
