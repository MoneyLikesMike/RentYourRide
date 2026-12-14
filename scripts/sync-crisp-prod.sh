#!/usr/bin/env bash
# Push Crisp website token into AWS ryr-prod-secrets.
# Michael creates the token in Crisp and runs this locally — never commit the values.
# Does NOT deploy the API; after this succeeds run: AWS_PROFILE=ryr-prod npm run api:deploy:prod
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/aws-profile.sh"; ryr_aws_profile prod
export AWS_REGION="${AWS_REGION:-us-east-2}"
SECRET_ID="${CRISP_AWS_SECRET_ID:-ryr-prod-secrets}"
DEFAULT_WEBSITE_ID="065277e6-bbc9-4e14-936d-66e377740234"

die() {
  echo "sync-crisp-prod: $*" >&2
  exit 1
}

cleanup() {
  unset CRISP_TOKEN_ID CRISP_TOKEN_KEY CRISP_WEBSITE_ID CURRENT UPDATED HTTP_CODE TIER 2>/dev/null || true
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

echo "Crisp token for production (typing is hidden — paste, then press Enter)."
echo "Create a website token: Crisp → Settings → Workspace Settings → Advanced → API Token → Generate."
echo "Real members — no test-only guard. Nothing is sent automatically; this only stores keys in AWS."
echo "Nothing was saved to AWS yet."
echo ""

printf 'CRISP_TOKEN_ID (paste identifier, Enter): '
read -rs CRISP_TOKEN_ID
echo
CRISP_TOKEN_ID="${CRISP_TOKEN_ID#"${CRISP_TOKEN_ID%%[![:space:]]*}"}"
CRISP_TOKEN_ID="${CRISP_TOKEN_ID%"${CRISP_TOKEN_ID##*[![:space:]]}"}"
if [[ -z "${CRISP_TOKEN_ID}" ]]; then
  die "CRISP_TOKEN_ID was empty — paste the identifier (typing stays blank on purpose)"
fi
echo "  got ${#CRISP_TOKEN_ID} characters"

printf 'CRISP_TOKEN_KEY (paste key, Enter): '
read -rs CRISP_TOKEN_KEY
echo
CRISP_TOKEN_KEY="${CRISP_TOKEN_KEY#"${CRISP_TOKEN_KEY%%[![:space:]]*}"}"
CRISP_TOKEN_KEY="${CRISP_TOKEN_KEY%"${CRISP_TOKEN_KEY##*[![:space:]]}"}"
if [[ -z "${CRISP_TOKEN_KEY}" ]]; then
  die "CRISP_TOKEN_KEY was empty — paste the key (typing stays blank on purpose)"
fi
echo "  got ${#CRISP_TOKEN_KEY} characters"

read -r -p "CRISP_WEBSITE_ID [${DEFAULT_WEBSITE_ID}]: " CRISP_WEBSITE_ID
CRISP_WEBSITE_ID="${CRISP_WEBSITE_ID:-$DEFAULT_WEBSITE_ID}"
CRISP_WEBSITE_ID="${CRISP_WEBSITE_ID#"${CRISP_WEBSITE_ID%%[![:space:]]*}"}"
CRISP_WEBSITE_ID="${CRISP_WEBSITE_ID%"${CRISP_WEBSITE_ID##*[![:space:]]}"}"
if [[ -z "${CRISP_WEBSITE_ID}" ]]; then
  die "CRISP_WEBSITE_ID is required"
fi

crisp_probe() {
  local tier="$1"
  curl -sS -o /dev/null -w '%{http_code}' \
    --get \
    -u "${CRISP_TOKEN_ID}:${CRISP_TOKEN_KEY}" \
    -H "X-Crisp-Tier: ${tier}" \
    "https://api.crisp.chat/v1/website/${CRISP_WEBSITE_ID}"
}

# Website tokens first; plugin tokens need X-Crisp-Tier: plugin.
HTTP_CODE=$(crisp_probe website) || die "Could not reach api.crisp.chat"
TIER=website
if [[ "${HTTP_CODE}" != "200" ]]; then
  HTTP_CODE=$(crisp_probe plugin) || die "Could not reach api.crisp.chat"
  TIER=plugin
fi

if [[ "${HTTP_CODE}" == "200" ]]; then
  echo "Crisp token OK (${TIER})"
else
  die "Crisp API returned HTTP ${HTTP_CODE} — nothing saved. Re-copy identifier + key from Crisp (website token: Workspace Settings → Advanced → API Token). Wrong tier or a rolled token also returns 401."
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

unset CRISP_TOKEN_ID CRISP_TOKEN_KEY CRISP_WEBSITE_ID CURRENT UPDATED HTTP_CODE TIER

echo ""
echo "Done. Crisp keys are in ${SECRET_ID}."
echo "Identity verification stays off until you turn it on in Crisp."
echo "Next: AWS_PROFILE=ryr-prod npm run api:deploy:prod"
echo "Boot log should show \"Crisp: configured\"."
