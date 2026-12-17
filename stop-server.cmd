@echo off
setlocal
node "%~dp0cli.mjs" daemon-stop %*
exit /b %ERRORLEVEL%
