# Run API with project venv (recommended). From backend/: .\run.ps1
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path ".\.venv\Scripts\python.exe")) {
    Write-Host "Creating .venv and installing dependencies..."
    python -m venv .venv
    & .\.venv\Scripts\pip.exe install -r requirements.txt
}
& .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
