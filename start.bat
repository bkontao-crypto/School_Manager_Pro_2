@echo off
chcp 65001 >nul
title SCHOOL MANAGER PRO - Demarrage Local
setlocal enabledelayedexpansion

:: Ajout automatique de PostgreSQL au PATH si present
for %%V in (18 17 16 15) do (
    if exist "C:\Program Files\PostgreSQL\%%V\bin\pg_dump.exe" (
        set "PATH=C:\Program Files\PostgreSQL\%%V\bin;!PATH!"
    )
)

echo ==================================================
echo   SCHOOL MANAGER PRO - Demarrage du serveur
echo ==================================================
echo.

if not exist ".env" (
    echo [ERREUR] Fichier .env introuvable. Lancez d'abord install.bat.
    pause
    exit /b 1
)

if not exist "client\dist\index.html" (
    echo Build client absent, compilation en cours...
    pushd client
    call npm install && call npm run build
    popd
)

echo Demarrage de l'application sur http://localhost:3000 ...
echo (Appuyez sur Ctrl+C pour arreter le serveur)
echo.
start "" "http://localhost:3000"
call npm run start:prod
pause
