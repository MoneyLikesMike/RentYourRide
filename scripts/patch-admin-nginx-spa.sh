#!/usr/bin/env bash
# Patch admin nginx so SPA fallback never swallows missing *.js (esp. service-worker.js).
# Run on the admin EC2 as root/sudo.
set -euo pipefail

CONF="${1:-/etc/nginx/nginx.conf}"
MARKER="ryr-admin-spa-js-guard"

if grep -q "$MARKER" "$CONF" 2>/dev/null; then
  echo "nginx already patched ($MARKER)"
  nginx -t
  systemctl reload nginx || service nginx reload || true
  exit 0
fi

python3 - "$CONF" "$MARKER" <<'PY'
import sys
from pathlib import Path

path = Path(sys.argv[1])
marker = sys.argv[2]
text = path.read_text()
needle = """        # Serve React app
        location / {
            try_files $uri /index.html;
        }"""
replacement = f"""        # {marker}: never fall back to index.html for JS (legacy SW + Vite assets)
        location = /service-worker.js {{
            default_type application/javascript;
            add_header Cache-Control "no-cache, no-store, must-revalidate";
            add_header Content-Type "application/javascript; charset=utf-8" always;
            try_files $uri =404;
        }}

        location ~* \\.js$ {{
            try_files $uri =404;
        }}

        # Serve React app
        location / {{
            try_files $uri /index.html;
        }}"""
if needle not in text:
    # Broader match: any try_files SPA fallback inside server
    import re
    pat = re.compile(
        r"(\s*)location\s+/\s*\{\s*try_files\s+\$uri\s+/index\.html;\s*\}",
        re.M,
    )
    if not pat.search(text):
        raise SystemExit(f"Could not find SPA location / block in {path}")
    text = pat.sub(
        lambda m: replacement.replace("\n        ", "\n" + m.group(1)),
        text,
        count=1,
    )
else:
    text = text.replace(needle, replacement, 1)

path.write_text(text)
print(f"patched {path}")
PY

nginx -t
systemctl reload nginx || service nginx reload || true
echo "nginx reloaded"
