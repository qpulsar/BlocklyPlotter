#!/bin/bash
# Site kullanicisiyla (root DEGIL) calistirilir: bash deploy/update.sh
set -euo pipefail
[ "$(id -u)" -ne 0 ] || { echo "Hata: root ile calistirmayin." >&2; exit 1; }
cd "$(dirname "$0")/.."
service=blocklyplotter.service
url=https://bloklyplotter.korkusuz.gen.tr

git pull --ff-only origin main
bash deploy/deploy.sh   # bagimliliklar + collectstatic + .htaccess

# migrate burada calismaz: veritabanina yalnizca servis erisir, her baslangicta kendisi calistirir
systemctl is-active --quiet blocklyplotter-restart.path || {
    echo "Hata: yeniden baslatma izleyicisi kurulu degil. Root ile bir kez: bash deploy/install-root.sh" >&2; exit 1; }
old=$(systemctl show -p InvocationID --value "$service")
touch ../tmp/restart
for _ in $(seq 60); do
    sleep 1
    [ "$(systemctl show -p InvocationID --value "$service")" != "$old" ] && systemctl is-active --quiet "$service" && break
done
if [ "$(systemctl show -p InvocationID --value "$service")" = "$old" ] || ! systemctl is-active --quiet "$service"; then
    echo "Hata: servis yeniden baslamadi. Root ile bakin: journalctl -u $service -n 50" >&2; exit 1
fi

for path in / /editor/ /login/ /signup/; do
    code=$(curl -s -o /dev/null -w '%{http_code}' "$url$path") || true
    echo "$code $path"
    [ "$code" = 200 ] || fail=1
done
[ -z "${fail:-}" ] || { echo "Hata: bazi sayfalar acilmiyor." >&2; exit 1; }
echo "Guncelleme tamamlandi: $(git log -1 --format='%h %s')"
