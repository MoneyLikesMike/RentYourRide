#!/usr/bin/env bash
# Push Crisp website token into AWS ryr-dev-secrets and redeploy Nest API to bedev.
# Michael creates the token in Crisp and runs this locally — never commit the values.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

export AWS_PROFILE="${AWS_PROFILE:-dev}"
export AWS_REGION="${AWS_REGION:-us-east-2}"
SECRET_ID="${CRISP_AWS_SECRET_ID:-ryr-dev-secrets}"
DEFAULT_WEBSITE_ID="065277e6-bbc9-4e14-936d-66e377740234"

die() {
  echo "sync-crisp-dev: $*" >&2
  exit 1
}

cleanup() {
  unset CRISP_TOKEN_ID CRISP_TOKEN_KEY CRISP_WEBSITE_ID CURRENT UPDATED HTTP_CODE 2>/dev/null || true
}
trap cleanup EXIT

if ! command -v aws >/dev/null 2>&1; then
  die "aws CLI not found"
fi
if ! command -v jq >/dev/null 2>&1; then
  die "jq not found (brew install jq)"
fi
if ! command -v curl >/dev/null 2>&1; then
  die "curl not found"
fi

echo "Crisp website token for bedev (typing is hidden for the token fields)."
echo "Create the token in Crisp → Settings → Website settings → API / Plugins."
echo ""

printf 'CRISP_TOKEN_ID: '
read -rs CRISP_TOKEN_ID
echo
printf 'CRISP_TOKEN_KEY: '
read -rs CRISP_TOKEN_KEY
echo
read -r -p "CRISP_WEBSITE_ID [${DEFAULT_WEBSITE_ID}]: " CRISP_WEBSITE_ID
CRISP_WEBSITE_ID="${CRISP_WEBSITE_ID:-$DEFAULT_WEBSITE_ID}"

if [[ -z "${CRISP_TOKEN_ID}" ]]; then
  die "CRISP_TOKEN_ID is required"
fi
if [[ -z "${CRISP_TOKEN_KEY}" ]]; then
  die "CRISP_TOKEN_KEY is required"
fi
if [[ -z "${CRISP_WEBSITE_ID}" ]]; then
  die "CRISP_WEBSITE_ID is required"
fi

# One check call — print only OK or HTTP status, never the token values.
HTTP_CODE=$(
  curl -sS -o /dev/null -w '%{http_code}' \
    -u "${CRISP_TOKEN_ID}:${CRISP_TOKEN_KEY}" \
    -H 'X-Crisp-Tier: website' \
    -H 'Content-Type: application/json' \
    "https://api.crisp.chat/v1/website/${CRISP_WEBSITE_ID}"
) || die "Could not reach api.crisp.chat"

if [[ "${HTTP_CODE}" == "200" ]]; then
  echo "Crisp token OK"
else
  die "Crisp API returned HTTP ${HTTP_CODE}"
fi

echo "Fetching ${SECRET_ID} from AWS (${AWS_PROFILE})…"
CURRENT=$(aws secretsmanager get-secret-value \
  --secret-id "${SECRET_ID}" \
  --region "${AWS_REGION}" \
  --query SecretString \
  --output text) || die "Could not read ${SECRET_ID}. Run: aws sso login --profile ${AWS_PROFILE}"

UPDATED=$(
  printf '%s' "${CURRENT}" | jq \
    --arg wid "${CRISP_WEBSITE_ID}" \
    --arg tid "${CRISP_TOKEN_ID}" \
    --arg tkey "${CRISP_TOKEN_KEY}" \
    '.CRISP_WEBSITE_ID = $wid | .CRISP_TOKEN_ID = $tid | .CRISP_TOKEN_KEY = $tkey'
) || die "jq merge failed"

aws secretsmanager put-secret-value \
  --secret-id "${SECRET_ID}" \
  --region "${AWS_REGION}" \
  --secret-string "${UPDATED}" >/dev/null
echo "Updated ${SECRET_ID} Crisp keys in AWS"

# Drop secret material before deploy (deploy reads Secrets Manager itself).
unset CRISP_TOKEN_ID CRISP_TOKEN_KEY CRISP_WEBSITE_ID CURRENT UPDATED HTTP_CODE

echo ""
echo "Deploying Nest API to bedev…"
npm run api:deploy:dev

echo ""
echo "Done. Bedev will log \"Crisp: configured\" on boot when the keys are present."
