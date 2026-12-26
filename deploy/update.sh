#!/bin/bash
# Sunucuda kodu gunceller (git pull), bagimlilik/statik dosyalari yeniler ve Django servisini yeniden baslatir.
# Kullanim: bash deploy/update.sh [branch]   (varsayilan: mevcut branch)
set -euo pipefail

app="$(cd "$(dirname "$0")/.." && pwd)"
branch="${1:-}"
service="blocklyplotter.service"

run_as_owner() {
    local owner
    owner="$(stat -c '%U' "$app" 2>/dev/null || stat -f '%Su' "$app")"
    if [ "$(id -u)" -eq 0 ] && [ "$owner" != "root" ]; then
        su -s /bin/bash "$owner" -c "$1"
    else
        bash -c "$1"
    fi
}

echo "==> Git guncelleniyor..."
if [ -n "$branch" ]; then
    run_as_owner "cd '$app' && git fetch origin '$branch' && git checkout '$branch' && git pull --ff-only origin '$branch'"
else
    run_as_owner "cd '$app' && git pull --ff-only"
fi

echo "==> Bagimliliklar ve statik dosyalar guncelleniyor..."
run_as_owner "cd '$app' && bash deploy/deploy.sh"

echo "==> $service yeniden baslatiliyor..."
if [ "$(id -u)" -eq 0 ]; then
    systemctl restart "$service"
    systemctl status "$service" --no-pager -l | head -n 15
else
    sudo systemctl restart "$service"
    sudo systemctl status "$service" --no-pager -l | head -n 15
fi

echo "==> Guncelleme tamamlandi."
