$ErrorActionPreference="Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)
if (!(Test-Path .venv)) { python -m venv .venv }
$python = (Resolve-Path .venv/Scripts/python.exe).Path
if (!(Test-Path frontend/node_modules)){Push-Location frontend; npm.cmd ci; Pop-Location}
& $python -m pip install -r backend/requirements.lock
if ($LASTEXITCODE) {throw "Install failed"}
$env:DEMO="true"
Push-Location backend
& $python -m alembic upgrade head
if ($LASTEXITCODE) {throw "Migration failed"}
$api=Start-Process -PassThru -WindowStyle Hidden -FilePath $python -ArgumentList "-m uvicorn app.main:app --no-access-log"
Pop-Location
try {Set-Location frontend; npm.cmd run dev} finally {if(!$api.HasExited){$api.Kill()}}