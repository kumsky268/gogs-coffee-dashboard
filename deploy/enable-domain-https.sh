#!/usr/bin/env bash
set -euo pipefail

if [ $# -lt 1 ]; then
  echo "Cara pakai: bash deploy/enable-domain-https.sh gogscoffeereview.my.id"
  exit 1
fi

DOMAIN="$1"
APP_DIR="$HOME/gogs-coffee-dashboard"

echo "[1/3] Memasang Certbot Let's Encrypt untuk $DOMAIN ..."
sudo apt-get update -y
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y certbot python3-certbot-nginx

echo "[2/3] Menyiapkan blok domain $DOMAIN pada Nginx & meminta sertifikat SSL HTTPS..."
sudo tee /etc/nginx/sites-available/gogs-coffee >/dev/null <<EOF
server {
    listen 80 default_server;
    server_name $DOMAIN www.$DOMAIN;

    client_max_body_size 20M;

    location /api/stream {
        proxy_pass http://127.0.0.1:3001/api/stream;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto \$scheme;
    }
}
EOF

sudo ln -sf /etc/nginx/sites-available/gogs-coffee /etc/nginx/sites-enabled/gogs-coffee
sudo nginx -t && sudo systemctl reload nginx

# Pasang SSL HTTPS untuk domain utama (dan otomatis aktifkan redirect HTTP -> HTTPS)
sudo certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect

if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow 'Nginx Full' >/dev/null 2>&1 || true
fi

echo "[3/3] Memperbarui PUBLIC_BASE_URL=https://$DOMAIN pada backend/.env ..."
if [ -f "$APP_DIR/backend/.env" ]; then
  if grep -q '^PUBLIC_BASE_URL=' "$APP_DIR/backend/.env"; then
    sed -i "s|^PUBLIC_BASE_URL=.*|PUBLIC_BASE_URL=https://$DOMAIN|" "$APP_DIR/backend/.env"
  else
    echo "PUBLIC_BASE_URL=https://$DOMAIN" >> "$APP_DIR/backend/.env"
  fi
  pm2 restart gogs-coffee --update-env
fi

echo ""
echo "============================================================"
echo "  HTTPS BERHASIL AKTIF!"
echo "  Dashboard : https://$DOMAIN"
echo "  Scan QR   : https://$DOMAIN/qr"
echo "============================================================"
