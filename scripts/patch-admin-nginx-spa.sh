#!/usr/bin/env bash
# Install the known-good admin nginx.conf (A4.1 JS guard + A4.2 cache headers).
# Prefer a template shipped next to this script, or /tmp/admin-nginx.conf.template.
set -euo pipefail

CONF="${1:-/etc/nginx/nginx.conf}"
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TEMPLATE="${ADMIN_NGINX_TEMPLATE:-}"
if [[ -z "$TEMPLATE" ]]; then
  for candidate in \
    "$SCRIPT_DIR/admin-nginx.conf.template" \
    /tmp/admin-nginx.conf.template \
    /tmp/patch-admin-nginx-spa.sh.dir/admin-nginx.conf.template; do
    if [[ -f "$candidate" ]]; then
      TEMPLATE="$candidate"
      break
    fi
  done
fi

if [[ -z "${TEMPLATE:-}" || ! -f "$TEMPLATE" ]]; then
  echo "admin nginx template not found" >&2
  exit 1
fi

BACKUP="/etc/nginx/nginx.conf.bak-a4-2-$(date +%Y%m%d%H%M%S)"
cp -a "$CONF" "$BACKUP"
echo "backup $BACKUP"

cp -a "$TEMPLATE" "$CONF"
nginx -t
systemctl reload nginx || service nginx reload || true
echo "nginx installed from $TEMPLATE and reloaded"
