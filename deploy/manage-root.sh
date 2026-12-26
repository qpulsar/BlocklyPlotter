#!/bin/bash
# Ornek: blocklyplotter-manage createsuperuser
site=/home/korkusuz/domains/bloklyplotter.korkusuz.gen.tr
exec systemd-run --quiet --pty --wait --collect --uid=blocklyplotter --gid=blocklyplotter \
  -p WorkingDirectory=$site/app -p ProtectHome=tmpfs -p ProtectSystem=strict -p PrivateNetwork=yes \
  -p NoNewPrivileges=yes -p CapabilityBoundingSet= -p UMask=0077 \
  -p BindReadOnlyPaths=$site/app -p BindReadOnlyPaths=$site/venv \
  -p StateDirectory=blocklyplotter -p StateDirectoryMode=0700 \
  -p LoadCredential=secret_key:/etc/blocklyplotter/secret_key \
  -E DJANGO_SETTINGS_MODULE=BlocklyPlotter.settings_production -E BP_HOST=bloklyplotter.korkusuz.gen.tr \
  -E BP_DATA_DIR=/var/lib/blocklyplotter -E PYTHONDONTWRITEBYTECODE=1 \
  /bin/sh -c 'BP_SECRET_KEY_FILE="$CREDENTIALS_DIRECTORY/secret_key" exec ../venv/bin/python manage.py "$@"' manage "$@"
