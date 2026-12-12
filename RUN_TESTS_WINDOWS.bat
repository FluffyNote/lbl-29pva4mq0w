@echo off
cd /d "%~dp0"
for %%f in (test_*.js) do (node "%%f" >nul 2>&1 && echo PASS %%f || echo FAIL %%f)
echo.
echo Browser tests need: pip install playwright ^&^& playwright install chromium
for %%f in (test_*ui*.py) do (python "%%f" >nul 2>&1 && echo PASS %%f || echo FAIL %%f)
pause
