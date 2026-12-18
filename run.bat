@echo off
setlocal
echo === Launching KINETRIONA Industrial Reliability Platform ===

if not exist ".venv\Scripts\python.exe" (
    echo [ERROR] Virtual environment not found. Run setup.bat first.
    exit /b 1
)

if not exist "frontend\dist\index.html" (
    echo [INFO] Building frontend production bundle...
    pushd frontend
    call npm run build
    if errorlevel 1 (
        popd
        exit /b 1
    )
    popd
)

echo [INFO] Starting KINETRIONA server at http://127.0.0.1:8041
echo [INFO] API docs available at http://127.0.0.1:8041/api/docs
.\.venv\Scripts\python.exe -m uvicorn app.main:app --app-dir backend --host 127.0.0.1 --port 8041
if errorlevel 1 (
    echo [ERROR] KINETRIONA server exited unexpectedly.
    pause
    exit /b 1
)
endlocal
