#!/usr/bin/env bash
# Customer website: Cache-Control for SPA HTML vs hashed /assets/.
# Patches the active server in /etc/nginx/nginx.conf (root /var/www/html).
# Also updates conf.d/spa.conf when present (may be unused).
set -euo pipefail

MARKER="ryr-web-cache-a4-2"

patch_file() {
  local CONF="$1"
  [[ -f "$CONF" ]] || return 0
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

        location = /.well-known/apple-developer-merchantid-domain-association {{
            default_type application/octet-stream;
            add_header Cache-Control "public, max-age=3600" always;
        }}

        location ^~ /assets/ {{
            add_header Cache-Control "public, max-age=31536000, immutable" always;
            try_files $uri =404;
        }}
"""

# Drop prior marker / index.html / assets blocks
text = re.sub(
    rf"\n[ \t]*# {re.escape(marker)}.*?(?=\n[ \t]*location|\n[ \t]*\}})",
    "\n",
    text,
    count=1,
    flags=re.S,
)
text = re.sub(
    r"\n[ \t]*location = /index\.html\s*\{\s*add_header Cache-Control \"no-cache\" always;\s*\}\s*",
    "\n",
    text,
)
text = re.sub(
    r"\n[ \t]*location \^~ /assets/\s*\{[^}]*\}\s*",
    "\n",
    text,
    flags=re.S,
)
text = re.sub(
    r"\n[ \t]*location = /\.well-known/apple-developer-merchantid-domain-association\s*\{[^}]*\}\s*",
    "\n",
    text,
    flags=re.S,
)

# Add no-cache to every SPA location / that uses try_files … index.html
def add_no_cache(m: re.Match) -> str:
    block = m.group(0)
    if 'Cache-Control "no-cache"' in block:
        return block
    return re.sub(
        r"(location\s+/\s*\{)",
        r'\1\n            add_header Cache-Control "no-cache" always;',
        block,
        count=1,
    )

text, n = re.subn(
    r"location\s+/\s*\{(?:[^{}]|\n)*?try_files[^\n]*index\.html[^\n]*;(?:[^{}]|\n)*?\}",
    add_no_cache,
    text,
)
if n == 0:
    raise SystemExit(f"No SPA location / found in {path}")

# Insert assets + index.html once, before the last SPA location /
if f"# {marker}" not in text:
    matches = list(
        re.finditer(
            r"\n([ \t]*)location\s+/\s*\{(?:[^{}]|\n)*?try_files[^\n]*index\.html",
            text,
        )
    )
    if not matches:
        raise SystemExit(f"Could not anchor assets block in {path}")
    m = matches[-1]
    indent = m.group(1)
    insert = snippet.replace("        ", indent)
    text = text[: m.start()] + "\n" + insert + text[m.start() :]

path.write_text(text)
print(f"patched {path} ({n} location / block(s))")
PY
}

patch_file /etc/nginx/nginx.conf
patch_file /etc/nginx/conf.d/spa.conf

nginx -t
systemctl reload nginx || service nginx reload || true
echo "nginx reloaded"
