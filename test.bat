@echo off
setlocal
echo === KINETRIONA Automated Test Suite ===

if not exist ".venv\Scripts\python.exe" (
    echo [ERROR] Virtual environment not found. Run setup.bat first.
    exit /b 1
)

echo [1/3] Running backend Pytest suite...
.\.venv\Scripts\python.exe -m pytest tests -v
if errorlevel 1 (
    echo [FAIL] Backend tests failed.
    exit /b 1
)

echo [2/3] Running frontend Vitest suite...
pushd frontend
call npm test
if errorlevel 1 (
    popd
    echo [FAIL] Frontend tests failed.
    exit /b 1
)
popd

echo [3/3] Running Playwright full-stack E2E and responsive verification...
.\.venv\Scripts\python.exe scripts\verify_e2e_and_capture.py
if errorlevel 1 (
    echo [FAIL] Playwright verification failed.
    exit /b 1
)

echo [PASS] All KINETRIONA test suites passed!
endlocal
