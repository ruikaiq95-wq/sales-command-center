@echo off
setlocal
cd /d "%~dp0"
set "SALES_NODE="
for /f "delims=" %%N in ('where node 2^>nul') do if not defined SALES_NODE set "SALES_NODE=%%N"
if not defined SALES_NODE for /d %%R in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime*") do if exist "%%R\dependencies\node\bin\node.exe" set "SALES_NODE=%%R\dependencies\node\bin\node.exe"
if not defined SALES_NODE (
  echo Node.js was not found. Install Node.js 22 or later, then reopen this launcher.
  pause
  exit /b 1
)
"%SALES_NODE%" -e "process.exit(Number(process.versions.node.split('.')[0]) >= 22 ? 0 : 1)"
if errorlevel 1 (
  echo Sales Command Center needs Node.js 22 or later. Update Node.js and reopen this launcher.
  pause
  exit /b 1
)
if /i "%~1"=="--benchmark" goto benchmark
if /i "%~1"=="--verify-local" goto verifylocal
"%SALES_NODE%" launcher.mjs
if errorlevel 1 pause

exit /b %errorlevel%
:benchmark
"%SALES_NODE%" scripts\evaluate-local.mjs --report --replay docs\benchmarks\windows-1.4.0.json
set "BENCHMARK_EXIT=%errorlevel%"
pause
exit /b %BENCHMARK_EXIT%
:verifylocal
"%SALES_NODE%" --test --test-reporter=dot
if errorlevel 1 goto verificationfailed
"%SALES_NODE%" scripts\browser-check.mjs --local-replay
if errorlevel 1 goto verificationfailed
echo Windows verification passed.
pause
exit /b 0
:verificationfailed
echo Windows verification failed. See the error above.
pause
exit /b 1
