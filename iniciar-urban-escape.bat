@echo off
chcp 65001 > nul
title Urban Escape - First Person Runner

echo ==========================================================
echo            URBAN ESCAPE: FIRST-PERSON RUNNER
echo ==========================================================
echo.
echo Iniciando el servidor de desarrollo y abriendo el navegador...
echo.

cd /d "%~dp0"

if not exist "node_modules" (
    echo [INFO] Detectada primera ejecucion. Instalando dependencias...
    call npm.cmd install
    if errorlevel 1 (
        echo [ERROR] Fallo la instalacion de paquetes. Verifica tu conexion y Node.js.
        pause
        exit /b 1
    )
)

echo [OK] Servidor listo.
echo Presiona Ctrl+C en cualquier momento para detener el juego.
echo.

call npm.cmd run dev
pause
