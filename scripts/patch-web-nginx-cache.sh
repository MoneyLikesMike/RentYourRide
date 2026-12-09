#!/usr/bin/env bash
# Customer website: Cache-Control for SPA HTML vs hashed /assets/.
# Patches /etc/nginx/conf.d/spa.conf when present, else inserts into nginx.conf.
set -euo pipefail

MARKER="ryr-web-cache-a4-2"

if [[ -f /etc/nginx/conf.d/spa.conf ]]; then
  CONF=/etc/nginx/conf.d/spa.conf
else
  CONF=/etc/nginx/nginx.conf
fi

echo "Patching $CONF"
cp -a "$CONF" "${CONF}.bak-a4-2-$(date +%Y%m%d%H%M%S)"

python3 - "$CONF" "$MARKER" <<'PY'
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
marker = sys.argv[2]
text = path.read_text()

snippet = f"""
    # {marker}
    location = /index.html {{
        add_header Cache-Control "no-cache" always;
    }}

    location ^~ /assets/ {{
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }}
"""

# Remove prior marker block
text = re.sub(
    rf"\n\s*# {re.escape(marker)}.*?(?=\n\s*location|\n\s*\}})",
    "\n",
    text,
    count=1,
    flags=re.S,
)
text = re.sub(
    r"\n\s*location = /index\.html\s*\{\s*add_header Cache-Control \"no-cache\" always;\s*\}\s*",
    "\n",
    text,
)
text = re.sub(
    r"\n\s*location \^~ /assets/\s*\{[^}]*\}\s*",
    "\n",
    text,
    flags=re.S,
)

# Ensure location / has no-cache (first occurrence that uses try_files … index.html)
def add_no_cache(m: re.Match) -> str:
    block = m.group(0)
    if 'Cache-Control "no-cache"' in block or "Cache-Control 'no-cache'" in block:
        return block
    return re.sub(
        r"(location\s+/\s*\{)",
        r'\1\n        add_header Cache-Control "no-cache" always;',
        block,
        count=1,
    )

text, n = re.subn(
    r"location\s+/\s*\{(?:[^{}]|\n)*?try_files[^\n]*index\.html[^\n]*;(?:[^{}]|\n)*?\}",
    add_no_cache,
    text,
    count=1,
)
if n == 0:
    raise SystemExit("Could not find SPA location / with try_files … index.html")

if f"# {marker}" not in text and "location ^~ /assets/" not in text:
    text = re.sub(
        r"(\n)(\s*location\s+/\s*\{)",
        r"\1" + snippet + r"\2",
        text,
        count=1,
    )

path.write_text(text)
print(f"patched {path}")
PY

nginx -t
systemctl reload nginx || service nginx reload || true
echo "nginx reloaded"
