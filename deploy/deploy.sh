#!/bin/bash
# Site kullanicisiyla (root DEGIL) calistirilir: venv, kutuphaneler, statik dosyalar, .htaccess
set -euo pipefail
app="$(cd "$(dirname "$0")/.." && pwd)"; site="$(dirname "$app")"; web="$site/public_html"
umask 022
cd "$app"
[ -d "$site/venv" ] || python3 -m venv "$site/venv"
"$site/venv/bin/pip" install -q --no-cache-dir --only-binary=:all: --no-binary=django-ranged-response -r requirements.txt
[ -d static/vendor/blockly ] || bash deploy/fetch-vendor.sh
key=$(mktemp); trap 'rm -f "$key"' EXIT
python3 -c 'import secrets; print(secrets.token_urlsafe(64))' > "$key"
DJANGO_SETTINGS_MODULE=BlocklyPlotter.settings_production BP_HOST=localhost BP_DATA_DIR=/nonexistent \
  BP_SECRET_KEY_FILE="$key" BP_STATIC_ROOT="$web/static" "$site/venv/bin/python" manage.py collectstatic --noinput
install -m 644 deploy/htaccess "$web/.htaccess"
chmod -R go+rX,go-w "$app" "$site/venv" "$web/static"
