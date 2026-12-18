@echo off
rem Levanta SOLO el backend (para usar el frontend de Vercel). Pensado para una PC nueva.
rem Requisitos: Node.js 22.13 o superior (https://nodejs.org). Si hay carpeta "traslado", la usa.
title Backend CPVS (puerto 3001)
cd /d "%~dp0"

node -v >nul 2>&1 || ( echo Falta instalar Node.js 22 o superior: https://nodejs.org & pause & exit /b 1 )

rem 1) Base y configuracion traidas desde la otra PC
if exist "traslado\clinica_biomedico.sqlite" if not exist "database\clinica_biomedico.sqlite" (
  copy /y "traslado\clinica_biomedico.sqlite" "database\clinica_biomedico.sqlite" >nul && echo Base de datos restaurada desde "traslado".
)
if exist "traslado\.env" if not exist "backend\.env" (
  copy /y "traslado\.env" "backend\.env" >nul && echo Configuracion restaurada desde "traslado".
)
if not exist "database\clinica_biomedico.sqlite" (
  echo ATENCION: no hay base de datos. Se creara una vacia con datos de ejemplo del sistema.
)
if not exist "backend\.env" (
  echo ATENCION: falta backend\.env ^(CORS_ORIGIN, JWT_SECRET^). Copialo desde "traslado" o desde .env.example.
  pause & exit /b 1
)

rem 2) Dependencias (solo la primera vez)
if not exist "backend\node_modules" (
  echo Instalando dependencias del backend...
  pushd backend & call npm install & popd
)

rem 3) Arranque
echo.
echo Backend en http://localhost:3001  (health: http://localhost:3001/health)
echo Cerra esta ventana para apagarlo.
cd backend
call npm run seed
call npm run dev
pause
