#!/usr/bin/env bash
# Build admin dashboard for production and deploy to admin EC2 (/var/www/html).
# Keeps the previous tree at /var/www/html.prev for rollback.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/aws-profile.sh"; ryr_aws_profile prod
export AWS_REGION="${AWS_REGION:-us-east-2}"
ADMIN_INSTANCE_ID="${ADMIN_INSTANCE_ID:-i-0a68bf9ea1bb7c22f}"
BUCKET="${DEPLOY_BUCKET:-prod-ryrbs}"
KEY="deploy/admin-dist.tgz"
ROLLBACK_DIR="/var/www/html.prev"

cd "$ROOT/apps/admin"
echo "==> Building admin for production (VITE_API_ORIGIN=https://backend.rentyourride.ca)"
npm run build

rm -f /tmp/admin-dist.tgz
tar -czf /tmp/admin-dist.tgz -C dist .
aws s3 cp /tmp/admin-dist.tgz "s3://${BUCKET}/${KEY}" --region "$AWS_REGION"

# Ship nginx template + installer (A4.1 JS guard + A4.2 cache headers).
aws s3 cp "$ROOT/scripts/patch-admin-nginx-spa.sh" "s3://${BUCKET}/deploy/patch-admin-nginx-spa.sh" --region "$AWS_REGION"
aws s3 cp "$ROOT/scripts/admin-nginx.conf.template" "s3://${BUCKET}/deploy/admin-nginx.conf.template" --region "$AWS_REGION"

PARAMS=$(mktemp)
cat > "$PARAMS" <<REMOTE
{
  "commands": [
    "set -e",
    "aws s3 cp s3://${BUCKET}/${KEY} /tmp/admin-dist.tgz --region ${AWS_REGION}",
    "aws s3 cp s3://${BUCKET}/deploy/patch-admin-nginx-spa.sh /tmp/patch-admin-nginx-spa.sh --region ${AWS_REGION}",
    "aws s3 cp s3://${BUCKET}/deploy/admin-nginx.conf.template /tmp/admin-nginx.conf.template --region ${AWS_REGION}",
    "rm -rf /tmp/admin-dist && mkdir -p /tmp/admin-dist",
    "tar -xzf /tmp/admin-dist.tgz -C /tmp/admin-dist",
    "test -f /tmp/admin-dist/service-worker.js",
    "if [ -d /var/www/html ] && [ \"\$(ls -A /var/www/html 2>/dev/null)\" ]; then sudo rm -rf ${ROLLBACK_DIR} && sudo mkdir -p ${ROLLBACK_DIR} && sudo rsync -a /var/www/html/ ${ROLLBACK_DIR}/; fi",
    "sudo rsync -a --delete /tmp/admin-dist/ /var/www/html/",
    "sudo rm -rf /var/www/html/static",
    "sudo chown -R nginx:nginx /var/www/html/",
    "sudo ADMIN_NGINX_TEMPLATE=/tmp/admin-nginx.conf.template bash /tmp/patch-admin-nginx-spa.sh /etc/nginx/nginx.conf",
    "curl -sf http://127.0.0.1/health; echo",
    "curl -sI http://127.0.0.1/ | tr -d '\\r' | head -12",
    "curl -sI http://127.0.0.1/trips | tr -d '\\r' | head -12",
    "ASSET=\$(ls /var/www/html/assets/*.js 2>/dev/null | head -1)",
    "echo ASSET=\$ASSET",
    "curl -sI http://127.0.0.1/assets/\$(basename \$ASSET) | tr -d '\\r' | head -12",
    "test ! -d /var/www/html/static && echo NO_LEGACY_STATIC=1",
    "echo ROLLBACK_READY=${ROLLBACK_DIR}"
  ]
}
REMOTE

CMD_ID=$(aws ssm send-command \
  --instance-ids "$ADMIN_INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --timeout-seconds 120 \
  --parameters "file://${PARAMS}" \
  --query Command.CommandId --output text)
rm -f "$PARAMS"

echo "SSM deploy: $CMD_ID (waiting...)"
for _ in $(seq 1 20); do
  STATUS=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" --query Status --output text)
  [[ "$STATUS" == "Success" || "$STATUS" == "Failed" ]] && break
  sleep 3
done
aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" \
  --query '[Status,StandardOutputContent,StandardErrorContent]' --output text

echo ""
echo "==> Done. Open https://admin.rentyourride.ca (PRODUCTION chip). Rollback: sudo rsync -a --delete ${ROLLBACK_DIR}/ /var/www/html/"
