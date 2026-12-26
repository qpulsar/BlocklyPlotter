#!/bin/bash
# root ile bir kez calistirilir: sistem kullanicisi, gizli anahtar, systemd servisi
set -euo pipefail
cd "$(dirname "$0")"
id blocklyplotter &>/dev/null || useradd --system --user-group --no-create-home --home-dir /nonexistent --shell /usr/sbin/nologin blocklyplotter
install -d -m 700 /etc/blocklyplotter
[ -s /etc/blocklyplotter/secret_key ] || (umask 077; python3 -c 'import secrets; print(secrets.token_urlsafe(64))' > /etc/blocklyplotter/secret_key)
install -m 644 blocklyplotter.service blocklyplotter.socket blocklyplotter-restart.service blocklyplotter-restart.path /etc/systemd/system/
install -m 700 manage-root.sh /usr/local/sbin/blocklyplotter-manage
systemctl daemon-reload
systemctl enable --now blocklyplotter.socket
systemctl enable --now blocklyplotter-restart.path
systemctl enable blocklyplotter.service
systemctl restart blocklyplotter.service
systemctl --no-pager --lines=5 status blocklyplotter.service
