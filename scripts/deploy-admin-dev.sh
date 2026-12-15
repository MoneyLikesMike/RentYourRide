#!/usr/bin/env bash
# Build admin dashboard for admindev (bedev API) and deploy to the admindev EC2.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/lib/aws-profile.sh"; ryr_aws_profile dev
export AWS_REGION="${AWS_REGION:-us-east-2}"
ADMIN_INSTANCE_ID="${ADMIN_INSTANCE_ID:-}"
BUCKET="${DEPLOY_BUCKET:-dev-ryrbs}"
KEY="deploy/admin-dist.tgz"
API_ORIGIN="${VITE_API_ORIGIN:-https://bedev.rentyourride.ca}"

if [ -z "$ADMIN_INSTANCE_ID" ]; then
  # Prefer an instance tagged for admin; fall back to Name containing Admin.
  ADMIN_INSTANCE_ID=$(aws ec2 describe-instances \
    --filters "Name=instance-state-name,Values=running" \
    --query "Reservations[].Instances[].[InstanceId,Tags[?Key=='Name'].Value|[0]]" \
    --output text | awk 'BEGIN{IGNORECASE=1} /admin/ {print $1; found=1; exit} END{if(!found) exit 1}' || true)
fi
if [ -z "${ADMIN_INSTANCE_ID:-}" ]; then
  echo "Could not find a running admin EC2. Set ADMIN_INSTANCE_ID." >&2
  exit 1
fi

cd "$ROOT/apps/admin"
echo "==> Building admin for admindev (VITE_API_ORIGIN=${API_ORIGIN})"
VITE_API_ORIGIN="$API_ORIGIN" npm run build

rm -f /tmp/admin-dist.tgz
tar -czf /tmp/admin-dist.tgz -C dist .
aws s3 cp /tmp/admin-dist.tgz "s3://${BUCKET}/${KEY}" --region "$AWS_REGION"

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
    "sudo mkdir -p /var/www/html.prev",
    "if [ ! -f /var/www/html.prev/.rollback-marker ]; then sudo rsync -a /var/www/html/ /var/www/html.prev/ && sudo touch /var/www/html.prev/.rollback-marker; fi",
    "sudo rsync -a --delete /tmp/admin-dist/ /var/www/html/",
    "sudo rm -rf /var/www/html/static",
    "sudo chown -R nginx:nginx /var/www/html/ || sudo chown -R www-data:www-data /var/www/html/ || true",
    "sudo ADMIN_NGINX_TEMPLATE=/tmp/admin-nginx.conf.template bash /tmp/patch-admin-nginx-spa.sh /etc/nginx/nginx.conf",
    "curl -sf http://127.0.0.1/ >/dev/null && echo ok || echo serve-check-failed",
    "curl -sI http://127.0.0.1/ | tr -d '\\r' | head -12",
    "curl -sI http://127.0.0.1/trips | tr -d '\\r' | head -12",
    "ASSET=\$(ls /var/www/html/assets/*.js 2>/dev/null | head -1)",
    "echo ASSET=\$ASSET",
    "curl -sI http://127.0.0.1/assets/\$(basename \$ASSET) | tr -d '\\r' | head -12",
    "test ! -d /var/www/html/static && echo NO_LEGACY_STATIC=1"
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

echo "SSM deploy: $CMD_ID → $ADMIN_INSTANCE_ID (waiting...)"
for _ in $(seq 1 30); do
  STATUS=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" --query Status --output text)
  [[ "$STATUS" == "Success" || "$STATUS" == "Failed" || "$STATUS" == "Cancelled" ]] && break
  sleep 3
done
aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$ADMIN_INSTANCE_ID" \
  --query '[Status,StandardOutputContent,StandardErrorContent]' --output text

echo ""
echo "==> Done. Open https://admindev.rentyourride.ca (API ${API_ORIGIN})"
