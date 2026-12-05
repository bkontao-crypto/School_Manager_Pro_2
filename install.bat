@echo off
chcp 65001 >nul
title SCHOOL MANAGER PRO - Installation Locale
setlocal enabledelayedexpansion

echo ==================================================
echo   SCHOOL MANAGER PRO - Installation (a faire 1 fois)
echo ==================================================
echo.

:: Ajout automatique de PostgreSQL 18 (et versions courantes) au PATH si present
for %%V in (18 17 16 15) do (
    if exist "C:\Program Files\PostgreSQL\%%V\bin\pg_dump.exe" (
        set "PATH=C:\Program Files\PostgreSQL\%%V\bin;!PATH!"
    )
)

echo [1/5] Installation des dependances serveur...
call npm install
if errorlevel 1 (
    echo [ERREUR] Echec de npm install a la racine.
    pause
    exit /b 1
)

echo.
echo [2/5] Verification du fichier .env...
if not exist ".env" (
    if exist ".env.example" (
        copy ".env.example" ".env" >nul
        echo Fichier .env cree depuis .env.example.
    ) else (
        (
            echo NODE_ENV=production
            echo PORT=3000
            echo JWT_SECRET=changez_moi_par_une_cle_secrete_longue
            echo ADMIN_PASSWORD=SuperAdmin
            echo TRUST_PROXY=1
            echo RATE_LIMIT_PER_MIN=1200
            echo PGHOST=127.0.0.1
            echo PGPORT=5432
            echo PGUSER=postgres
            echo PGPASSWORD=votre_mot_de_passe
            echo PGDATABASE=school_manager_pro2
            echo DATABASE_URL=postgresql://postgres:votre_mot_de_passe@127.0.0.1:5432/school_manager_pro2
        ) > ".env"
        echo Fichier .env genere par defaut.
    )
    echo.
    echo ==================================================
    echo  IMPORTANT : renseignez vos identifiants PostgreSQL
    echo  dans le fichier .env ^(sur UNE SEULE ligne pour DATABASE_URL^).
    echo ==================================================
    notepad ".env"
) else (
    echo .env existe deja, conserve.
)

echo.
echo [3/5] Compilation du client ^(front-end^)...
pushd client
call npm install
if errorlevel 1 (
    popd
    echo [ERREUR] Echec de npm install dans client.
    pause
    exit /b 1
)
call npm run build
if errorlevel 1 (
    popd
    echo [ERREUR] Echec du build client.
    pause
    exit /b 1
)
popd

echo.
echo [4/5] Pre-verification PostgreSQL...
call npm run db:preflight
if errorlevel 1 (
    echo [ATTENTION] La pre-verification a signale un avertissement ^(ex. pg_dump ou connexion^).
    echo Verifiez votre fichier .env avant de continuer.
    pause
)

echo.
echo [5/5] Initialisation et migrations de la base de donnees...
call npm run db:init
if errorlevel 1 (
    echo [ERREUR] Echec de db:init.
    pause
    exit /b 1
)
call npm run db:migrate
if errorlevel 1 (
    echo [ERREUR] Echec de db:migrate.
    pause
    exit /b 1
)

echo.
set /p LOAD_SEED="Voulez-vous charger les donnees de demonstration ? (O/N) : "
if /i "%LOAD_SEED%"=="O" (
    call npm run db:seed
)

echo.
set /p CREATE_SA="Voulez-vous creer un compte Superadmin maintenant ? (O/N) : "
if /i "%CREATE_SA%"=="O" (
    call npm run superadmin:create
)

echo.
echo ==================================================
echo   Installation terminee !
echo   Lancez start.bat pour demarrer le serveur.
echo ==================================================
pause
