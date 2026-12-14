#!/usr/bin/env bash
# Restore legacy Admin-old UI on https://admin.rentyourride.ca from an S3
# rollback tarball. Admindev now serves the new apps/admin, so this script
# MUST NOT copy from live admindev.
#
# Usage:
#   AWS_PROFILE=ryr-prod bash scripts/deploy-admin-legacy-prod.sh \
#     s3://prod-ryrbs/deploy/admin-legacy-rollback-20261209.tgz
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/aws-profile.sh"; ryr_aws_profile prod
export AWS_REGION="${AWS_REGION:-us-east-2}"
ADMIN_INSTANCE_ID="${ADMIN_INSTANCE_ID:-i-0a68bf9ea1bb7c22f}"
BUCKET="${DEPLOY_BUCKET:-prod-ryrbs}"
KEY="deploy/admin-legacy-dist.tgz"
ROLLBACK_URI="${1:-}"

die() {
  echo "deploy-admin-legacy-prod: $*" >&2
  exit 1
}

if [[ -z "${ROLLBACK_URI}" ]]; then
  die "refused — admindev serves the new admin. Restore legacy only from an S3 rollback tarball, e.g.:
  AWS_PROFILE=ryr-prod bash scripts/deploy-admin-legacy-prod.sh s3://prod-ryrbs/deploy/admin-legacy-rollback-20261209.tgz"
fi

case "${ROLLBACK_URI}" in
  s3://*/deploy/admin-legacy-rollback-*.tgz) ;;
  *)
    die "refused — expected an s3://…/deploy/admin-legacy-rollback-*.tgz URI, got: ${ROLLBACK_URI}"
    ;;
esac

WORK="/tmp/admin-legacy-prod"
echo "==> Fetching legacy admin rollback from ${ROLLBACK_URI}"
rm -rf "$WORK"
mkdir -p "$WORK"
aws s3 cp "${ROLLBACK_URI}" /tmp/admin-legacy-rollback-src.tgz --region "$AWS_REGION"
tar -xzf /tmp/admin-legacy-rollback-src.tgz -C "$WORK"
cd "$WORK"

# Sanity: legacy CRA layout, not the new Vite admin.
if [[ ! -f index.html ]]; then
  die "rollback tarball has no index.html"
fi
if grep -q 'assets/index-' index.html 2>/dev/null && [[ ! -d static/js ]]; then
  die "rollback tarball looks like the new Vite admin — refusing"
fi
if [[ ! -d static/js ]] && [[ ! -d static/css ]]; then
  die "rollback tarball missing static/js (expected legacy CRA build)"
fi

# Ensure production hosts if the tarball was saved from admindev.
find . -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' \) -print0 |
  while IFS= read -r -d '' f; do
    sed -i '' \
      -e 's|https://admindev\.rentyourride\.ca|https://admin.rentyourride.ca|g' \
      -e 's|admindev\.rentyourride\.ca|admin.rentyourride.ca|g' \
      -e 's|https://bedev\.rentyourride\.ca|https://backend.rentyourride.ca|g' \
      -e 's|bedev\.rentyourride\.ca|backend.rentyourride.ca|g' \
      "$f"
  done

echo "ok" > health

echo "==> Packaging + uploading"
rm -f /tmp/admin-legacy-dist.tgz
tar -czf /tmp/admin-legacy-dist.tgz .
aws s3 cp /tmp/admin-legacy-dist.tgz "s3://${BUCKET}/${KEY}" --region "$AWS_REGION"

PARAMS=$(mktemp)
cat > "$PARAMS" <<REMOTE
{
  "commands": [
    "set -e",
    "aws s3 cp s3://${BUCKET}/${KEY} /tmp/admin-legacy-dist.tgz --region ${AWS_REGION}",
    "rm -rf /tmp/admin-legacy-dist && mkdir -p /tmp/admin-legacy-dist",
    "tar -xzf /tmp/admin-legacy-dist.tgz -C /tmp/admin-legacy-dist",
    "if [ -d /var/www/html ] && [ \"\$(ls -A /var/www/html 2>/dev/null)\" ]; then sudo rm -rf /var/www/html.prev && sudo mkdir -p /var/www/html.prev && sudo rsync -a /var/www/html/ /var/www/html.prev/; fi",
    "sudo rsync -a --delete /tmp/admin-legacy-dist/ /var/www/html/",
    "sudo chown -R nginx:nginx /var/www/html/",
    "test -f /var/www/html/index.html",
    "curl -sf http://127.0.0.1/health || true"
  ]
}
REMOTE

CMD_ID=$(aws ssm send-command \
  --instance-ids "$ADMIN_INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --timeout-seconds 180 \
  --parameters "file://${PARAMS}" \
  --query Command.CommandId --output text)
rm -f "$PARAMS"

echo "SSM deploy: $CMD_ID (waiting...)"
for _ in $(seq 1 30); do
  STATUS=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" --query Status --output text)
  [[ "$STATUS" == "Success" || "$STATUS" == "Failed" || "$STATUS" == "Cancelled" || "$STATUS" == "TimedOut" ]] && break
  sleep 3
done
aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" \
  --query '[Status,StandardOutputContent,StandardErrorContent]' --output text

echo ""
echo "==> Done. Open https://admin.rentyourride.ca (hard-refresh). Source was ${ROLLBACK_URI}"
