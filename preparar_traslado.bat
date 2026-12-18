@echo off
rem Empaqueta la base de datos y la configuracion del backend en la carpeta "traslado"
rem para llevarlas a otra computadora (pendrive, OneDrive, etc.).
rem Hacelo CON EL BACKEND APAGADO (cerra su ventana) para que la copia quede completa.
cd /d "%~dp0"
if not exist "database\clinica_biomedico.sqlite" (
  echo No encuentro database\clinica_biomedico.sqlite. Abortado.
  pause & exit /b 1
)
if not exist traslado mkdir traslado
del /q "traslado\clinica_biomedico.sqlite" 2>nul
node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('database/clinica_biomedico.sqlite');d.exec(\"VACUUM INTO 'traslado/clinica_biomedico.sqlite'\");console.log('Base copiada (instantanea limpia).')"
if errorlevel 1 ( echo Fallo la copia de la base. & pause & exit /b 1 )
copy /y "backend\.env" "traslado\.env" >nul && echo Configuracion (.env) copiada.
echo.
echo Listo. Lleva la carpeta "traslado" a la otra PC y copiala dentro de la carpeta del proyecto.
echo (El .env tiene la clave JWT: no lo subas a GitHub ni lo compartas.)
pause
