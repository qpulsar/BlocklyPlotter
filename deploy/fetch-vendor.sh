#!/bin/bash
# Arayuz kutuphanelerini surum + sha256 dogrulamasiyla indirir
set -euo pipefail
dest="$(cd "$(dirname "$0")/.." && pwd)/static/vendor"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
get() { # paket surum sha256
  curl -fsS -o "$tmp/$1.tgz" "https://registry.npmjs.org/$1/-/$1-$2.tgz"
  echo "$3  $tmp/$1.tgz" | sha256sum -c --quiet
  mkdir -p "$tmp/$1" "$dest/$1"; tar -xzf "$tmp/$1.tgz" -C "$tmp/$1" --strip-components=1
}
get blockly 13.5.1 aecb10c61cf92f6685089cd526bff67e740635b09ddb0a8f2eef091dc9fb0245
get bootstrap 5.3.9 06bdf78289c3c12ea99d40df84eedf6278c724c73eebf38f11f3a65b44ec8c94
get bootstrap-icons 1.11.3 c68c68dc483cc06c897873d2452e23d33f21865d205edc51349332313bdfdae5
cp -r "$tmp"/blockly/{blockly.min.js,javascript_compressed.js,media} "$dest/blockly/"
cp "$tmp"/bootstrap/dist/css/bootstrap.min.css "$tmp"/bootstrap/dist/js/bootstrap.bundle.min.js "$dest/bootstrap/"
cp -r "$tmp"/bootstrap-icons/font/{bootstrap-icons.css,fonts} "$dest/bootstrap-icons/"
