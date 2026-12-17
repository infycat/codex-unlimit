@echo off
setlocal
node "%~dp0cli.mjs" daemon-start %*
exit /b %ERRORLEVEL%
