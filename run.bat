@echo off
REM Chay du an Y Duoc tren Windows.
REM
REM   run.bat          che do dev (hot reload): web http://localhost:3000, API http://localhost:4000
REM   run.bat start    build roi chay ban production build
REM   run.bat setup    chi cai dat + chuan bi DB (khong chay server)
REM   run.bat stop     tat Postgres + Redis (docker compose down, GIU du lieu)
REM
REM Bien tuy chon: set SKIP_INSTALL=1 (bo qua pnpm install), set SKIP_SEED=1 (bo qua seed).

setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

set "MODE=%~1"
if "%MODE%"=="" set "MODE=dev"
if /i "%MODE%"=="help" goto :usage
if /i "%MODE%"=="-h" goto :usage
if /i "%MODE%"=="--help" goto :usage
if /i not "%MODE%"=="dev" if /i not "%MODE%"=="start" if /i not "%MODE%"=="setup" if /i not "%MODE%"=="stop" (
  echo [LOI] Che do khong hop le: %MODE% ^(dung: dev ^| start ^| setup ^| stop^)
  exit /b 1
)

REM ---------- Docker ----------
where docker >nul 2>&1 || (
  echo [LOI] Chua cai Docker Desktop ^(can cho Postgres + Redis^).
  exit /b 1
)
docker info >nul 2>&1 || (
  echo [LOI] Khong ket noi duoc Docker. Hay mo Docker Desktop va doi no khoi dong xong.
  exit /b 1
)

if /i "%MODE%"=="stop" (
  echo.
  echo ^> Tat Postgres + Redis
  docker compose down
  exit /b %ERRORLEVEL%
)

REM ---------- Node + pnpm ----------
where node >nul 2>&1 || (
  echo [LOI] Chua cai Node.js ^(can ^>= 20.19, khuyen dung 22 LTS^).
  exit /b 1
)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>20||(a===20&&b>=19)?0:1)" || (
  echo [LOI] Node qua cu, can ^>= 20.19.
  exit /b 1
)
where pnpm >nul 2>&1 || (
  echo.
  echo ^> Bat pnpm qua corepack
  call corepack enable || (
    echo [LOI] Khong bat duoc corepack. Cai pnpm: npm install -g pnpm@10
    exit /b 1
  )
)

REM ---------- Moi truong ----------
echo.
echo ^> Chuan bi file moi truong
node scripts\prepare-env.mjs || exit /b 1

if not "%SKIP_INSTALL%"=="1" (
  echo.
  echo ^> Cai dependencies ^(pnpm install^)
  call pnpm install --frozen-lockfile || exit /b 1
)

REM ---------- Database ----------
echo.
echo ^> Khoi dong Postgres + Redis ^(docker compose^)
docker compose up -d --wait || exit /b 1

echo.
echo ^> Build package dung chung
call pnpm --filter @yduoc/shared build || exit /b 1

echo.
echo ^> Migrate database
call pnpm --filter @yduoc/api db:migrate || exit /b 1

if not "%SKIP_SEED%"=="1" (
  echo.
  echo ^> Seed ^(idempotent: chay lai khong nhan ban du lieu^)
  call pnpm --filter @yduoc/api db:seed || exit /b 1
)

if /i "%MODE%"=="setup" (
  echo.
  echo Da san sang. Chay run.bat de khoi dong server.
  exit /b 0
)

REM ---------- Chay ----------
echo.
echo   Web:       http://localhost:3000
echo   Dang nhap: http://localhost:3000/dang-nhap  ^(SUPER_ADMIN trong .env^)
echo   API:       http://localhost:4000/api/v1/health
echo   Swagger:   http://localhost:4000/api/docs
echo   Nhan Ctrl+C de dung ^(Postgres/Redis van chay; tat bang run.bat stop^).
echo.

if /i "%MODE%"=="start" (
  echo ^> Build production
  call pnpm build || exit /b 1
  call pnpm --parallel --filter @yduoc/api --filter @yduoc/web start
  exit /b %ERRORLEVEL%
)

call pnpm dev
exit /b %ERRORLEVEL%

:usage
echo Cach dung: run.bat [dev ^| start ^| setup ^| stop]
echo   dev    che do phat trien ^(mac dinh^)
echo   start  build va chay ban production build
echo   setup  chi cai dat va chuan bi database
echo   stop   tat Postgres + Redis ^(giu du lieu^)
exit /b 0
