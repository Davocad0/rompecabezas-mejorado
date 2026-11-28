@echo off
rem Doble clic para abrir Slide Puzzle: prende el servidor del juego y abre el navegador.
rem Deja esta ventana abierta mientras juegas. Para apagarlo, cierrala (o Ctrl+C).
title Slide Puzzle - servidor del juego
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo No encuentro Node.js. Instalalo desde https://nodejs.org y vuelve a abrir este archivo.
  pause
  exit /b 1
)

set "PUERTO=5173"
set "PAGINA=http://localhost:%PUERTO%"

rem Si ya esta prendido, solo abre la pagina.
powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1',%PUERTO%)).Close(); exit 0 } catch { exit 1 }"
if not errorlevel 1 (
  start "" "%PAGINA%"
  exit /b 0
)

if not exist node_modules (
  echo Instalando lo que necesita el juego. Solo pasa la primera vez...
  call npm install
  if errorlevel 1 (
    pause
    exit /b 1
  )
)

rem Abre la pagina apenas el servidor responda (en segundo plano, sin ventana).
start "" /min powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 90;$i++){ try { (New-Object Net.Sockets.TcpClient('127.0.0.1',%PUERTO%)).Close(); Start-Process '%PAGINA%'; break } catch { Start-Sleep 1 } }"

echo.
echo   Slide Puzzle se esta abriendo en el navegador:
echo     %PAGINA%
echo.
echo   Sin cuenta, entra con "Jugar como invitado".
echo   Deja esta ventana abierta mientras juegas.
echo   Para apagarlo, cierra esta ventana.
echo.
call npm run dev -- --port %PUERTO% --strictPort
pause
