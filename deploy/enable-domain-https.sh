#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Cara pakai: bash deploy/enable-domain-https.sh namadomain.my.id"
  exit 1
fi

DOMAIN="$1"
APP_DIR="$HOME/gogs-coffee-dashboard"

echo "Mengaktifkan domain $DOMAIN + SSL HTTPS gratis (Let's Encrypt)..."
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx

sudo sed -i "s/server_name _;/server_name $DOMAIN www.$DOMAIN;/" /etc/nginx/sites-available/gogs-coffee
sudo nginx -t && sudo systemctl reload nginx

sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect

if [ -f "$APP_DIR/backend/.env" ]; then
  if grep -q '^PUBLIC_BASE_URL=' "$APP_DIR/backend/.env"; then
    sed -i "s|^PUBLIC_BASE_URL=.*|PUBLIC_BASE_URL=https://$DOMAIN|" "$APP_DIR/backend/.env"
  else
    echo "PUBLIC_BASE_URL=https://$DOMAIN" >> "$APP_DIR/backend/.env"
  fi
  pm2 restart gogs-coffee --update-env
fi

echo "Selesai! Website & QR Code kini aktif di: https://$DOMAIN dan https://$DOMAIN/qr"
