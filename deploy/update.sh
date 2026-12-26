#!/bin/bash
# Site kullanicisiyla (root DEGIL) calistirilir:
# git pull yapar, deploy.sh ile bagimlilik/statik dosyalari gunceller ve servisi yeniden baslatmayi dener.
# Kullanim: bash deploy/update.sh [branch]
set -euo pipefail

if [ "$(id -u)" -eq 0 ]; then
    echo "Hata: Bu script root olarak degil, site kullanicisiyla calistirilmalidir." >&2
    exit 1
fi

app="$(cd "$(dirname "$0")/.." && pwd)"
branch="${1:-}"
service="blocklyplotter.service"

cd "$app"

echo "==> Git guncelleniyor..."
if [ -n "$branch" ]; then
    git fetch origin "$branch"
    git checkout "$branch"
    git pull --ff-only origin "$branch"
else
    git pull --ff-only
fi

echo "==> Bagimliliklar ve statik dosyalar guncelleniyor..."
bash deploy/deploy.sh

echo "==> $service yeniden baslatiliyor..."
if systemctl --user is-enabled "$service" &>/dev/null; then
    systemctl --user restart "$service"
    systemctl --user --no-pager --lines=5 status "$service"
elif command -v sudo &>/dev/null && sudo -n systemctl restart "$service" 2>/dev/null; then
    sudo -n systemctl --no-pager --lines=5 status "$service" || true
else
    echo "Uyari: Root yetkisi olmadigi icin sistem servisi ($service) otomatik yeniden baslatilamadi."
    echo "Kod ve statik dosyalar guncellendi. Servisi yeniden baslatmak icin root yetkili bir kullaniciyla su komutu calistirin:"
    echo "  sudo systemctl restart $service"
fi

echo "==> Guncelleme tamamlandi."
