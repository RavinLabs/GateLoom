@echo off
REM GateLoom CLI & TUI launcher (Windows)
REM Works both packaged and unpacked from repo.
setlocal
set "APP_DIR=%~dp0.."
set "GATELOOM_ALLOW_LOCAL_PATHS=1"

if exist "%APP_DIR%\server\dist\src\cli\index.js" (
  set "SERVER_DIR=%APP_DIR%\server"
) else if exist "%APP_DIR%\..\server\dist\src\cli\index.js" (
  set "SERVER_DIR=%APP_DIR%\..\server"
) else (
  echo GateLoom CLI not found under %APP_DIR% 1>&2
  exit /b 1
)

set "CLI_ENTRY=%SERVER_DIR%\dist\src\cli\index.js"
if not defined GATELOOM_DATA_DIR if exist "%SERVER_DIR%\data" set "GATELOOM_DATA_DIR=%SERVER_DIR%\data"

if "%~1"=="gui" (
  shift
  start "" "%APP_DIR%\..\GateLoom.exe"
  exit /b 0
)

where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node "%CLI_ENTRY%" %*
  exit /b %ERRORLEVEL%
)

set "ELECTRON_RUN_AS_NODE=1"
"%APP_DIR%\..\GateLoom.exe" "%CLI_ENTRY%" %*
exit /b %ERRORLEVEL%
