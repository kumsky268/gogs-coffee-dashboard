#!/usr/bin/env bash
set -euo pipefail

APP_DIR="$HOME/gogs-coffee-dashboard"
cd "$APP_DIR"
echo "[1/3] Menarik pembaruan kode terbaru dari GitHub..."
git pull origin main
echo "[2/3] Mem-build ulang Backend & Frontend..."
npm run build
echo "[3/3] Me-restart server Gogs Coffee di PM2..."
pm2 restart gogs-coffee --update-env
echo "Selesai! Pembaruan tampilan sudah aktif di website."
