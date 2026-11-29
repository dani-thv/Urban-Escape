# Script para iniciar Urban Escape en PowerShell
$Host.UI.RawUI.WindowTitle = "Urban Escape - First Person Runner"

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "           URBAN ESCAPE: FIRST-PERSON RUNNER              " -ForegroundColor Yellow
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

Set-Location -Path $PSScriptRoot

if (-not (Test-Path -Path "node_modules")) {
    Write-Host "[INFO] Instalando dependencias necesarias..." -ForegroundColor Green
    & npm.cmd install
}

Write-Host "[OK] Iniciando servidor Vite..." -ForegroundColor Green
Write-Host "Presiona Ctrl+C para detener el servidor.`n" -ForegroundColor DarkGray

& npm.cmd run dev
