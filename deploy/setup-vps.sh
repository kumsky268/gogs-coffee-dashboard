#!/usr/bin/env bash
set -euo pipefail

echo "============================================================"
echo "  AUTO-DEPLOY GOGS COFFEE REVIEW DASHBOARD (UBUNTU 24.04)"
echo "============================================================"

REPO_URL="https://github.com/kumsky268/gogs-coffee-dashboard.git"
APP_DIR="$HOME/gogs-coffee-dashboard"

# 1. Buat Swap Memory 2 GB jika belum ada (agar build & Playwright tidak pernah kehabisan RAM)
if ! sudo swapon --show | grep -q '/swapfile'; then
  echo "[1/7] Membuat Swap Memory 2 GB..."
  sudo fallocate -l 2G /swapfile || sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  if ! grep -q '/swapfile' /etc/fstab; then
    echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  fi
else
  echo "[1/7] Swap Memory sudah aktif."
fi

# 2. Matikan apache2 bawaan (jika ada) & siapkan konfigurasi Nginx IPv4 murni (IDCloudHost VM sering tanpa IPv6)
echo "[2/7] Menyiapkan paket sistem dasar & memperbaiki konfigurasi Nginx..."
sudo systemctl stop apache2 >/dev/null 2>&1 || true
sudo systemctl disable apache2 >/dev/null 2>&1 || true

sudo mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
sudo rm -f /etc/nginx/sites-enabled/default
if [ -f /etc/nginx/sites-available/default ]; then
  sudo sed -i '/\[::\]:80/d' /etc/nginx/sites-available/default || true
fi

sudo tee /etc/nginx/sites-available/gogs-coffee >/dev/null <<'EOF'
server {
    listen 80 default_server;
    server_name _;

    client_max_body_size 20M;

    # Khusus endpoint Real-Time Server-Sent Events (/api/stream) tanpa buffering
    location /api/stream {
        proxy_pass http://127.0.0.1:3001/api/stream;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
    }

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF
sudo ln -sf /etc/nginx/sites-available/gogs-coffee /etc/nginx/sites-enabled/gogs-coffee
sudo dpkg --configure -a || true

sudo apt-get update -y
if ! sudo DEBIAN_FRONTEND=noninteractive apt-get install -y curl git build-essential python3 nginx ca-certificates gnupg; then
  echo "      Menyelesaikan konfigurasi Nginx tanpa IPv6..."
  sudo rm -f /etc/nginx/sites-enabled/default
  if [ -f /etc/nginx/sites-available/default ]; then
    sudo sed -i '/\[::\]:80/d' /etc/nginx/sites-available/default || true
  fi
  sudo ln -sf /etc/nginx/sites-available/gogs-coffee /etc/nginx/sites-enabled/gogs-coffee
  sudo dpkg --configure -a
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -f -y
fi

# 3. Install Node.js 22 LTS & PM2
if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d 'v')" -lt 20 ]; then
  echo "[3/7] Menginstal Node.js 22 LTS..."
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y nodejs
else
  echo "[3/7] Node.js sudah terpasang: $(node -v)"
fi

if ! command -v pm2 >/dev/null 2>&1; then
  sudo npm install -g pm2
fi

# 4. Clone atau Pull repositori GitHub terbaru
echo "[4/7] Menyiapkan kode aplikasi dari GitHub..."
if [ -d "$APP_DIR/.git" ]; then
  cd "$APP_DIR"
  git pull origin main
else
  git clone "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

# 5. Install dependencies, kompilasi native SQLite, Playwright Chromium & Build
echo "[5/7] Menginstal dependencies npm & Playwright Chromium..."
npm install --no-audit --no-fund
npm install --prefix backend --no-audit --no-fund
npm install --prefix frontend --no-audit --no-fund
npm rebuild better-sqlite3 --prefix backend
sudo "$(command -v npx)" --prefix backend playwright install-deps chromium
npx --prefix backend playwright install chromium

echo "      Mem-build Backend & Frontend produksi..."
npm run build

# 6. Siapkan backend/.env jika belum ada
PUBLIC_IP="$(curl -4 -fsSL https://ifconfig.me 2>/dev/null || hostname -I | awk '{print $1}')"
ENV_FILE="$APP_DIR/backend/.env"
if [ ! -f "$ENV_FILE" ]; then
  echo "[6/7] Membuat konfigurasi backend/.env untuk http://$PUBLIC_IP ..."
  cat > "$ENV_FILE" <<EOF
GOOGLE_MAPS_CID=14791321943305136198
GOOGLE_REVIEW_QR_URL=
SCRAPE_INTERVAL_MINUTES=5
PORT=3001
HEADLESS=true
AUTO_SEED=true
APIFY_API_TOKEN=
APIFY_ACTOR_ID=compass~google-maps-reviews-scraper
APIFY_AUTO_SYNC=false
PUBLIC_BASE_URL=http://$PUBLIC_IP
EOF
else
  echo "[6/7] File backend/.env sudah ada, mempertahankan konfigurasi."
fi

# Jalankan aplikasi 24 jam via PM2
cd "$APP_DIR/backend"
if pm2 describe gogs-coffee >/dev/null 2>&1; then
  pm2 restart gogs-coffee --update-env
else
  pm2 start dist/index.js --name gogs-coffee
fi
pm2 save
sudo env PATH="$PATH" pm2 startup systemd -u "$USER" --hp "$HOME" >/dev/null 2>&1 || true

# 7. Aktifkan & Restart Nginx Reverse Proxy (Port 80 -> Port 3001, mendukung Real-Time SSE penuh)
echo "[7/7] Mengaktifkan Nginx Reverse Proxy..."
sudo rm -f /etc/nginx/sites-enabled/default
sudo ln -sf /etc/nginx/sites-available/gogs-coffee /etc/nginx/sites-enabled/gogs-coffee
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

if command -v ufw >/dev/null 2>&1 && sudo ufw status | grep -q "Status: active"; then
  sudo ufw allow OpenSSH >/dev/null 2>&1 || true
  sudo ufw allow 'Nginx Full' >/dev/null 2>&1 || true
fi

echo ""
echo "============================================================"
echo "  SELESAI! GOGS COFFEE DASHBOARD SUDAH ONLINE 24 JAM!"
echo "============================================================"
echo "  Dashboard Utama : http://$PUBLIC_IP"
echo "  Halaman Scan QR : http://$PUBLIC_IP/qr"
echo ""
echo "  Akun Login Awal:"
echo "  - Admin : username = admin  | password = gogsadmin123"
echo "  - User  : username = user   | password = gogsuser123"
echo "  (Segera ganti password Admin lewat menu Pengaturan!)"
echo "============================================================"
