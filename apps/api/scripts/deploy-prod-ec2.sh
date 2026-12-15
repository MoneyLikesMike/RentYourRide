#!/bin/bash
# Deploy Nest API to Production backend EC2 (port 8081). Requires ryr-prod AWS profile.
set -euo pipefail
# QA mail redirection is a bedev test aid. It must never be on for the live API.
if [ -n "${EMAIL_REDIRECT_QA_TO:-}" ]; then
  echo "REFUSING to deploy to production: EMAIL_REDIRECT_QA_TO is set (it is bedev only). Unset it and run again." >&2
  exit 1
fi
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../scripts/lib/aws-profile.sh"; ryr_aws_profile prod
export AWS_REGION="${AWS_REGION:-us-east-2}"
BACKEND_INSTANCE_ID="${BACKEND_INSTANCE_ID:-i-09d2607ccc3bafef5}"
BUCKET="${DEPLOY_BUCKET:-prod-ryrbs}"
KEY="deploy/nest-api-deploy.tgz"
NODE_RUNTIME_VERSION="${NODE_RUNTIME_VERSION:-24}"
SECRET_ID="${SECRET_ID:-ryr-prod-secrets}"
NEST_DATABASE="${NEST_DATABASE:-rentyourride_v2}"
TYPEORM_SYNCHRONIZE="${TYPEORM_SYNCHRONIZE:-0}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
npm run build
rm -rf /tmp/ryr-nest-deploy && mkdir -p /tmp/ryr-nest-deploy/migrations
cp -r dist package.json package-lock.json scripts /tmp/ryr-nest-deploy/
# The built email templates: the API renders them itself and sends through SES (src/notifications/email-render.ts).
mkdir -p /tmp/ryr-nest-deploy/email-templates
cp -r email-templates/html email-templates/templates.json /tmp/ryr-nest-deploy/email-templates/
# Production uses TYPEORM_SYNCHRONIZE=0 — ship SQL migrations and apply on the host.
cp -f src/migrations/*.sql /tmp/ryr-nest-deploy/migrations/
(cd /tmp/ryr-nest-deploy && COPYFILE_DISABLE=1 tar -czf /tmp/nest-api-deploy.tgz .)

echo "Fetching ${SECRET_ID} (profile ${AWS_PROFILE})..."
SECRET=$(aws secretsmanager get-secret-value --secret-id "$SECRET_ID" --region "$AWS_REGION" --query SecretString --output text)
if [ -n "$(echo "$SECRET" | jq -r '.EMAIL_REDIRECT_QA_TO // empty')" ]; then
  echo "REFUSING to deploy to production: ${SECRET_ID} has EMAIL_REDIRECT_QA_TO (it is bedev only). Remove it from the secret." >&2
  exit 1
fi
JWT=$(echo "$SECRET" | jq -r '.jwtSecret // .JWT_SECRET // empty')
STRIPE=$(echo "$SECRET" | jq -r '.stripeSecretKey // .STRIPE_SECRET_KEY // empty')
STRIPE_WEBHOOK=$(echo "$SECRET" | jq -r '.STRIPE_WEBHOOK_SECRET // .stripeWebhookSecret // empty')
DIDIT_API_KEY=$(echo "$SECRET" | jq -r '.DIDIT_API_KEY // empty')
DIDIT_WEBHOOK_SECRET=$(echo "$SECRET" | jq -r '.DIDIT_WEBHOOK_SECRET // empty')
DIDIT_CONSOLE_TEAM=$(echo "$SECRET" | jq -r '.DIDIT_CONSOLE_TEAM // empty')
DIDIT_CONSOLE_APP=$(echo "$SECRET" | jq -r '.DIDIT_CONSOLE_APP // empty')
PHONENUMBER=$(echo "$SECRET" | jq -r '.PHONENUMBER // empty')
SMS_PROTECT_CONFIGURATION_ID=$(echo "$SECRET" | jq -r '.SMS_PROTECT_CONFIGURATION_ID // empty')
EMAIL_FROM=$(echo "$SECRET" | jq -r '.EMAIL_FROM_ADDRESS // .AWS_PINPOINT_SENDER_ADDRESS // empty')
ADMIN_EMAIL=$(echo "$SECRET" | jq -r '.ADMIN_EMAIL // empty')
GEOCODE_KEY=$(echo "$SECRET" | jq -r '.GOOGLE_GEOCODING_API_KEY // .GOOGLE_MAPS_KEY // empty')
PLACES_KEY=$(echo "$SECRET" | jq -r '.GOOGLE_PLACES_API_KEY // empty')
MAILERLITE_API_TOKEN=$(echo "$SECRET" | jq -r '.MAILERLITE_API_TOKEN // .MAILERLITE_API_KEY // empty')
MAILERLITE_GROUP_ID=$(echo "$SECRET" | jq -r '.MAILERLITE_GROUP_ID // empty')
CRISP_WEBSITE_ID=$(echo "$SECRET" | jq -r '.CRISP_WEBSITE_ID // empty')
CRISP_TOKEN_ID=$(echo "$SECRET" | jq -r '.CRISP_TOKEN_ID // empty')
CRISP_TOKEN_KEY=$(echo "$SECRET" | jq -r '.CRISP_TOKEN_KEY // empty')
DB_URL=$(echo "$SECRET" | jq -r '.DATABASE_URL // .NEST_DATABASE_URL // empty')
# Oldest store builds allowed to use the app; older builds see "Update the app". Only raise
# MIN_IOS_BUILD once that build is live on the App Store, or nobody can update past the screen.
MIN_IOS_BUILD="${MIN_IOS_BUILD:-$(echo "$SECRET" | jq -r '.MIN_IOS_BUILD // empty')}"
MIN_ANDROID_BUILD="${MIN_ANDROID_BUILD:-$(echo "$SECRET" | jq -r '.MIN_ANDROID_BUILD // empty')}"

if [ -z "$DB_URL" ] || [ "$DB_URL" = "null" ]; then
  echo "Building DATABASE_URL from prod backend production.env..."
  aws s3 cp "$ROOT/scripts/get-prod-database-url.mjs" "s3://${BUCKET}/deploy/get-prod-database-url.mjs" --region "$AWS_REGION"
  RUN=$(mktemp)
  cat > "$RUN" <<REMOTE
{
  "commands": [
    "export HOME=/home/ec2-user",
    "export NODE_RUNTIME_VERSION=24",
    "source /home/ec2-user/.nvm/nvm.sh && nvm install $NODE_RUNTIME_VERSION >/tmp/nvm-install.log 2>&1 && nvm use $NODE_RUNTIME_VERSION >/tmp/nvm-use.log 2>&1",
    "aws s3 cp s3://${BUCKET}/deploy/get-prod-database-url.mjs /home/ec2-user/ryrbs/scripts/get-prod-database-url.mjs --region ${AWS_REGION}",
    "cd /home/ec2-user/ryrbs",
    "NEST_DATABASE=${NEST_DATABASE} node scripts/get-prod-database-url.mjs"
  ]
}
REMOTE
  CMD_ID=$(aws ssm send-command --instance-ids "$BACKEND_INSTANCE_ID" --document-name AWS-RunShellScript --timeout-seconds 60 --parameters "file://${RUN}" --query Command.CommandId --output text)
  rm -f "$RUN"
  for _ in $(seq 1 15); do
    STATUS=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$BACKEND_INSTANCE_ID" --query Status --output text)
    [[ "$STATUS" == "Success" || "$STATUS" == "Failed" ]] && break
    sleep 2
  done
  DB_URL=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$BACKEND_INSTANCE_ID" --query StandardOutputContent --output text | tr -d '\r' | grep '^postgresql://' | tail -1)
  if [ -z "$DB_URL" ]; then
    echo "ERROR: Could not build DATABASE_URL"
    aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$BACKEND_INSTANCE_ID" --query StandardErrorContent --output text
    exit 1
  fi
  echo "DATABASE_URL resolved for ${NEST_DATABASE}"
fi

cat > /tmp/nest-api.env <<ENV
DATABASE_URL=${DB_URL}
DATABASE_SSL=1
TYPEORM_SYNCHRONIZE=${TYPEORM_SYNCHRONIZE}
JWT_SECRET=${JWT}
PUBLIC_BASE_URL=https://backend.rentyourride.ca
PORT=8081
NODE_ENV=production
AWS_REGION=${AWS_REGION}
UPLOADS_DIR=/home/ec2-user/rentyourride-uploads
ADMIN_BASE_URL=https://admin.rentyourride.ca
PUBLIC_WEB_ORIGIN=https://www.rentyourride.ca
TRIP_COMPLETION_RULES=${TRIP_COMPLETION_RULES:-0}
# Set to the Terms effective date at release (e.g. 2026-12-28). Empty keeps the new late-extension fee / return reminders off.
RENTAL_POLICY_EFFECTIVE_AT=${RENTAL_POLICY_EFFECTIVE_AT:-}
# Redesigned transactional emails. Off until the release; pass BRANDED_EMAILS_V2=1 when cutting over.
BRANDED_EMAILS_V2=${BRANDED_EMAILS_V2:-0}
ENV

append_env() {
  local key="$1" val="$2" fallback="${3:-}"
  if [ -n "$val" ] && [ "$val" != "null" ]; then
    echo "${key}=${val}" >> /tmp/nest-api.env
  elif [ -n "$fallback" ]; then
    echo "${key}=${fallback}" >> /tmp/nest-api.env
  fi
}

append_env STRIPE_SECRET_KEY "$STRIPE"
append_env STRIPE_WEBHOOK_SECRET "$STRIPE_WEBHOOK"
append_env GOOGLE_GEOCODING_API_KEY "$GEOCODE_KEY"
append_env GOOGLE_PLACES_API_KEY "$PLACES_KEY"
# Live (…toiv…) + testing/fedev (…sito…) + legacy mobile web (7201…)
append_env GOOGLE_OAUTH_WEB_CLIENT_ID "" "524622562399-toivedknrhgcqcnclosv2012ss5bftrv.apps.googleusercontent.com,524622562399-sito90jpj9crnik6l14h77i3tbb1h3p8.apps.googleusercontent.com,72018389432-1u5ekal6enkntlov1q2rdjn2kij823qr.apps.googleusercontent.com"
append_env GOOGLE_OAUTH_IOS_CLIENT_ID "" "72018389432-rb2t4cj7pda7on5rj4bigvjkipgoqp2k.apps.googleusercontent.com"
append_env APPLE_CLIENT_ID "" "com.rentyourride.ios"
append_env APPLE_WEB_CLIENT_ID "" "com.rentyourride.web"
append_env DIDIT_API_KEY "$DIDIT_API_KEY"
append_env DIDIT_WEBHOOK_SECRET "$DIDIT_WEBHOOK_SECRET"
append_env DIDIT_CONSOLE_TEAM "$DIDIT_CONSOLE_TEAM"
append_env DIDIT_CONSOLE_APP "$DIDIT_CONSOLE_APP"
append_env PHONENUMBER "$PHONENUMBER"
append_env SMS_PROTECT_CONFIGURATION_ID "$SMS_PROTECT_CONFIGURATION_ID"
# Email goes out through SES (no Pinpoint). The From address is a verified SES identity; the name is "Rent Your Ride".
append_env EMAIL_FROM_ADDRESS "$EMAIL_FROM" "donotreply@rentyourride.ca"
append_env EMAIL_FROM_NAME "Rent Your Ride"
append_env ADMIN_EMAIL "$ADMIN_EMAIL" "donotreply@rentyourride.ca"
append_env MAILERLITE_API_TOKEN "$MAILERLITE_API_TOKEN"
append_env MAILERLITE_GROUP_ID "$MAILERLITE_GROUP_ID"
append_env CRISP_WEBSITE_ID "$CRISP_WEBSITE_ID"
append_env CRISP_TOKEN_ID "$CRISP_TOKEN_ID"
append_env CRISP_TOKEN_KEY "$CRISP_TOKEN_KEY"
append_env MIN_IOS_BUILD "$MIN_IOS_BUILD"
append_env MIN_ANDROID_BUILD "$MIN_ANDROID_BUILD"
# A4: transfer write-back + after-trip help→case import log counts only (no row writes).
echo "ADMIN_BOOTSTRAP_DRY_RUN=1" >> /tmp/nest-api.env
echo "MIN_IOS_BUILD=${MIN_IOS_BUILD:-0} MIN_ANDROID_BUILD=${MIN_ANDROID_BUILD:-0}"
echo "BEDEV_API_BASE_URL=https://bedev.rentyourride.ca" >> /tmp/nest-api.env
if [ -n "$CRISP_WEBSITE_ID" ] && [ "$CRISP_WEBSITE_ID" != "null" ] && \
   [ -n "$CRISP_TOKEN_ID" ] && [ "$CRISP_TOKEN_ID" != "null" ] && \
   [ -n "$CRISP_TOKEN_KEY" ] && [ "$CRISP_TOKEN_KEY" != "null" ]; then
  echo "Crisp keys present in ${SECRET_ID} (values not printed)"
else
  echo "WARNING: Crisp keys missing in ${SECRET_ID} — run npm run crisp:sync-prod first"
fi
chmod 600 /tmp/nest-api.env

aws s3 cp /tmp/nest-api-deploy.tgz "s3://${BUCKET}/${KEY}"
aws s3 cp /tmp/nest-api.env "s3://${BUCKET}/deploy/nest-api.env"

PARAMS=$(mktemp)
# Quoted heredoc so \" stays valid JSON. Bucket/region are fixed for prod.
cat > "$PARAMS" <<'REMOTE'
{
  "commands": [
    "set -e",
    "export HOME=/home/ec2-user",
    "export NODE_RUNTIME_VERSION=24",
    "APP_DIR=/home/ec2-user/rentyourride-nest-api",
    "UPLOADS_DIR=/home/ec2-user/rentyourride-uploads",
    "mkdir -p $UPLOADS_DIR/listings $UPLOADS_DIR/avatars $UPLOADS_DIR/articles $UPLOADS_DIR/team /home/ec2-user/tmp",
    "chown -R ec2-user:ec2-user $UPLOADS_DIR /home/ec2-user/tmp",
    "if [ -d $APP_DIR ]; then rm -rf $APP_DIR.rollback && mv $APP_DIR $APP_DIR.rollback; fi",
    "rm -rf $APP_DIR && mkdir -p $APP_DIR /tmp/nest-extract",
    "aws s3 cp s3://prod-ryrbs/deploy/nest-api-deploy.tgz /tmp/nest-api-deploy.tgz --region us-east-2",
    "aws s3 cp s3://prod-ryrbs/deploy/nest-api.env $APP_DIR/.env --region us-east-2",
    "chmod 600 $APP_DIR/.env",
    "tar -xzf /tmp/nest-api-deploy.tgz -C /tmp/nest-extract",
    "cp -a /tmp/nest-extract/. $APP_DIR/",
    "chown -R ec2-user:ec2-user $APP_DIR",
    "chown -R ec2-user:ec2-user /home/ec2-user/.nvm /home/ec2-user/.npm 2>/dev/null || true",
    "cd $APP_DIR && sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm install \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-install.log 2>&1 && nvm alias default \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-alias.log 2>&1 && nvm use \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-use.log 2>&1 && (command -v pm2 >/dev/null || npm install -g pm2 >/home/ec2-user/tmp/pm2-install.log 2>&1) && npm ci --omit=dev --ignore-scripts && npm rebuild bcrypt && test -d node_modules/@nestjs/core'",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && set -a && . /home/ec2-user/rentyourride-nest-api/.env && set +a && for f in $(ls /home/ec2-user/rentyourride-nest-api/migrations/*.sql | sort); do echo APPLYING $f; node /home/ec2-user/rentyourride-nest-api/scripts/run-sql-migration.mjs \"$f\"; done'",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && node /home/ec2-user/rentyourride-nest-api/scripts/assert-node-tz.mjs'",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && pm2 kill' 2>/dev/null || true",
    "chown -R ec2-user:ec2-user /home/ec2-user/.pm2 2>/dev/null || true",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && cd /home/ec2-user/rentyourride-nest-api && (pm2 delete ryr-nest-api 2>/dev/null || true) && pm2 start dist/main.js --name ryr-nest-api --interpreter node && pm2 save'",
    "sleep 12",
    "curl -sf http://127.0.0.1:8081/v1/health; echo",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && node -p \"JSON.stringify({version:process.version,icu:process.versions.icu,tz:process.versions.tz})\"'",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && node /home/ec2-user/rentyourride-nest-api/scripts/assert-tz-health.mjs'",
    "sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm use \"$NODE_RUNTIME_VERSION\" >/dev/null && pm2 list' | head -8"
  ]
}
REMOTE

CMD_ID=$(aws ssm send-command \
  --instance-ids "$BACKEND_INSTANCE_ID" \
  --document-name AWS-RunShellScript \
  --timeout-seconds 600 \
  --parameters "file://${PARAMS}" \
  --query Command.CommandId --output text)
rm -f "$PARAMS"
echo "SSM command: $CMD_ID (waiting...)"
for _ in $(seq 1 24); do
  STATUS=$(aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$BACKEND_INSTANCE_ID" --query Status --output text)
  [[ "$STATUS" == "Success" || "$STATUS" == "Failed" ]] && break
  sleep 10
done
aws ssm get-command-invocation --command-id "$CMD_ID" --instance-id "$BACKEND_INSTANCE_ID" \
  --query '[Status,StandardOutputContent,StandardErrorContent]' --output text | tail -40
