#!/usr/bin/env bash
# Chạy dự án Y Dược trên Linux / macOS.
#
#   ./run.sh          chế độ dev (hot reload): web http://localhost:3000, API http://localhost:4000
#   ./run.sh start    build rồi chạy bản production build (nhẹ hơn, không theo dõi file)
#   ./run.sh setup    chỉ cài đặt + chuẩn bị DB (không chạy server)
#   ./run.sh stop     tắt Postgres + Redis (docker compose down, GIỮ dữ liệu)
#
# Biến tùy chọn: SKIP_INSTALL=1 bỏ qua `pnpm install`, SKIP_SEED=1 bỏ qua seed.
set -euo pipefail

cd "$(dirname "$0")"
MODE="${1:-dev}"

info() { printf '\n\033[1;34m▶ %s\033[0m\n' "$*"; }
fail() { printf '\n\033[1;31m✘ %s\033[0m\n' "$*" >&2; exit 1; }

case "$MODE" in
  dev | start | setup | stop) ;;
  -h | --help | help)
    sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
    exit 0
    ;;
  *) fail "Chế độ không hợp lệ: $MODE (dùng: dev | start | setup | stop)" ;;
esac

# ---------- Docker ----------
command -v docker >/dev/null 2>&1 || fail "Chưa cài Docker (cần cho Postgres + Redis)."
if ! docker info >/dev/null 2>&1; then
  fail "Không kết nối được Docker. Hãy bật Docker; trên Linux có thể cần thêm user vào nhóm docker (sudo usermod -aG docker \$USER) rồi đăng nhập lại."
fi

if [ "$MODE" = "stop" ]; then
  info "Tắt Postgres + Redis"
  docker compose down
  exit 0
fi

# ---------- Node + pnpm ----------
command -v node >/dev/null 2>&1 || fail "Chưa cài Node.js (cần >= 20.19, khuyên dùng 22 LTS)."
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
NODE_MINOR="$(node -p 'process.versions.node.split(".")[1]')"
if [ "$NODE_MAJOR" -lt 20 ] || { [ "$NODE_MAJOR" -eq 20 ] && [ "$NODE_MINOR" -lt 19 ]; }; then
  fail "Node $(node -v) quá cũ, cần >= 20.19."
fi
if ! command -v pnpm >/dev/null 2>&1; then
  info "Bật pnpm qua corepack"
  corepack enable || fail "Không bật được corepack. Cài pnpm: npm install -g pnpm@10"
fi

# ---------- Môi trường ----------
info "Chuẩn bị file môi trường"
node scripts/prepare-env.mjs

if [ "${SKIP_INSTALL:-0}" != "1" ]; then
  info "Cài dependencies (pnpm install)"
  pnpm install --frozen-lockfile
fi

# ---------- Database ----------
info "Khởi động Postgres + Redis (docker compose)"
docker compose up -d --wait

info "Build package dùng chung"
pnpm --filter @yduoc/shared build

info "Migrate database"
pnpm --filter @yduoc/api db:migrate

if [ "${SKIP_SEED:-0}" != "1" ]; then
  info "Seed (idempotent: chạy lại không nhân bản dữ liệu)"
  pnpm --filter @yduoc/api db:seed
fi

if [ "$MODE" = "setup" ]; then
  info "Đã sẵn sàng. Chạy ./run.sh để khởi động server."
  exit 0
fi

# ---------- Chạy ----------
cat <<MSG

  Web:      http://localhost:3000
  Đăng nhập http://localhost:3000/dang-nhap  (SUPER_ADMIN trong .env)
  API:      http://localhost:4000/api/v1/health
  Swagger:  http://localhost:4000/api/docs
  Nhấn Ctrl+C để dừng (Postgres/Redis vẫn chạy; tắt bằng ./run.sh stop).

MSG

if [ "$MODE" = "start" ]; then
  info "Build production"
  pnpm build
  exec pnpm --parallel --filter @yduoc/api --filter @yduoc/web start
fi

if [ "$(uname -s)" = "Linux" ] && [ -r /proc/sys/fs/inotify/max_user_watches ]; then
  WATCHES="$(cat /proc/sys/fs/inotify/max_user_watches)"
  if [ "$WATCHES" -lt 524288 ]; then
    printf '\033[1;33m! fs.inotify.max_user_watches=%s thấp, chế độ dev có thể báo ENOSPC.\n  Sửa: sudo sysctl fs.inotify.max_user_watches=524288  (hoặc dùng ./run.sh start)\033[0m\n' "$WATCHES"
  fi
fi

exec pnpm dev
