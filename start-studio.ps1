$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

Write-Host "Starting SRIRAAM STUDIO..." -ForegroundColor Green

if (-not (Test-Path $VenvPython)) {
    Write-Host "Python virtualenv not found. Please run setup first." -ForegroundColor Red
    exit 1
}

$backendJob = Start-Process -FilePath $VenvPython `
    -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
    -WorkingDirectory $BackendDir `
    -PassThru

Write-Host "Python AI Engine starting on http://127.0.0.1:8000 (PID $($backendJob.Id))"

Set-Location $FrontendDir
if (-not (Test-Path (Join-Path $Root "data\sriraam_studio.db"))) {
    npx.cmd prisma db push
    npx.cmd tsx prisma/seed.ts
}

Write-Host "Starting Next.js Studio UI on http://localhost:3000"
try {
    npm.cmd run dev
}
finally {
    if ($backendJob -and -not $backendJob.HasExited) {
        Stop-Process -Id $backendJob.Id -Force
    }
}
