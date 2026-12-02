#!/bin/bash
# Reads e2e/maestro/.env.local. Does not print those values.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
set -a
# shellcheck disable=SC1091
source "$ROOT/e2e/maestro/.env.local"
set +a
export JAVA_HOME="${JAVA_HOME:-/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home}"
export PATH="$JAVA_HOME/bin:$HOME/.maestro/bin:$PATH"
DEVICE="$1"
WHO="$2"
FLOW="$3"
shift 3
if [ "$WHO" = "host" ]; then
  EMAIL="$HOST_EMAIL"
  PASSWORD="$HOST_PASSWORD"
else
  EMAIL="$GUEST_EMAIL"
  PASSWORD="${GUEST_PASSWORD:-}"
fi
cd "$ROOT"
maestro --device "$DEVICE" test "$FLOW" -e EMAIL="$EMAIL" -e PASSWORD="$PASSWORD" "$@"
