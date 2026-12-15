#!/bin/bash
# Deploy Nest API to Dev backend EC2 (port 8081). Run from repo root with AWS SSO logged in.
set -euo pipefail
. "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/../../../scripts/lib/aws-profile.sh"; ryr_aws_profile dev
export AWS_REGION="${AWS_REGION:-us-east-2}"
BACKEND_INSTANCE_ID="${BACKEND_INSTANCE_ID:-i-0107286b48e4e5189}"
BUCKET="dev-ryrbs"
KEY="deploy/nest-api-deploy.tgz"
NODE_RUNTIME_VERSION="${NODE_RUNTIME_VERSION:-24}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
npm run build
rm -rf /tmp/ryr-nest-deploy && mkdir -p /tmp/ryr-nest-deploy
cp -r dist package.json package-lock.json scripts /tmp/ryr-nest-deploy/
# The built email templates: the API renders them itself and sends through SES (src/notifications/email-render.ts).
mkdir -p /tmp/ryr-nest-deploy/email-templates
cp -r email-templates/html email-templates/templates.json /tmp/ryr-nest-deploy/email-templates/
# node_modules are installed on EC2 (Linux) — do not bundle macOS native addons like bcrypt
(cd /tmp/ryr-nest-deploy && COPYFILE_DISABLE=1 tar -czf /tmp/nest-api-deploy.tgz .)

echo "Fetching ryr-dev-secrets (local AWS profile; EC2 role cannot read Secrets Manager)..."
SECRET=$(aws secretsmanager get-secret-value --secret-id ryr-dev-secrets --region "$AWS_REGION" --query SecretString --output text)
DB_URL=$(echo "$SECRET" | jq -r .DATABASE_URL)
JWT=$(echo "$SECRET" | jq -r '.jwtSecret // .JWT_SECRET // empty')
PUB=$(echo "$SECRET" | jq -r '.PUBLIC_BASE_URL // empty')
STRIPE=$(echo "$SECRET" | jq -r '.STRIPE_SECRET_KEY // .stripeSecretKey // empty')
STRIPE_WEBHOOK=$(echo "$SECRET" | jq -r '.STRIPE_WEBHOOK_SECRET // .stripeWebhookSecret // empty')
PHONENUMBER=$(echo "$SECRET" | jq -r '.PHONENUMBER // empty')
VOICE_NUMBER=$(echo "$SECRET" | jq -r '.SMS_VOICE_ORIGINATION_IDENTITY // empty')
GEOCODE_KEY=$(echo "$SECRET" | jq -r '.GOOGLE_GEOCODING_API_KEY // .GOOGLE_MAPS_KEY // empty')
PLACES_KEY=$(echo "$SECRET" | jq -r '.GOOGLE_PLACES_API_KEY // empty')
GOOGLE_OAUTH_WEB=$(echo "$SECRET" | jq -r '.GOOGLE_OAUTH_WEB_CLIENT_ID // empty')
GOOGLE_OAUTH_IOS=$(echo "$SECRET" | jq -r '.GOOGLE_OAUTH_IOS_CLIENT_ID // empty')
APPLE_CLIENT=$(echo "$SECRET" | jq -r '.APPLE_CLIENT_ID // empty')
DIDIT_API_KEY=$(echo "$SECRET" | jq -r '.DIDIT_API_KEY // empty')
DIDIT_WEBHOOK_SECRET=$(echo "$SECRET" | jq -r '.DIDIT_WEBHOOK_SECRET // empty')
DIDIT_CONSOLE_TEAM=$(echo "$SECRET" | jq -r '.DIDIT_CONSOLE_TEAM // empty')
DIDIT_CONSOLE_APP=$(echo "$SECRET" | jq -r '.DIDIT_CONSOLE_APP // empty')
CRISP_WEBSITE_ID=$(echo "$SECRET" | jq -r '.CRISP_WEBSITE_ID // empty')
CRISP_TOKEN_ID=$(echo "$SECRET" | jq -r '.CRISP_TOKEN_ID // empty')
CRISP_TOKEN_KEY=$(echo "$SECRET" | jq -r '.CRISP_TOKEN_KEY // empty')
EMAIL_FROM=$(echo "$SECRET" | jq -r '.EMAIL_FROM_ADDRESS // .AWS_PINPOINT_SENDER_ADDRESS // empty')
ADMIN_EMAIL=$(echo "$SECRET" | jq -r '.ADMIN_EMAIL // empty')
MAILERLITE_API_TOKEN=$(echo "$SECRET" | jq -r '.MAILERLITE_API_TOKEN // .MAILERLITE_API_KEY // empty')
MAILERLITE_GROUP_ID=$(echo "$SECRET" | jq -r '.MAILERLITE_GROUP_ID // empty')
MIN_IOS_BUILD="${MIN_IOS_BUILD:-$(echo "$SECRET" | jq -r '.MIN_IOS_BUILD // empty')}"
MIN_ANDROID_BUILD="${MIN_ANDROID_BUILD:-$(echo "$SECRET" | jq -r '.MIN_ANDROID_BUILD // empty')}"
cat > /tmp/nest-api.env <<ENV
DATABASE_URL=${DB_URL}
DATABASE_SSL=1
TYPEORM_SYNCHRONIZE=1
JWT_SECRET=${JWT}
PUBLIC_BASE_URL=${PUB}
PORT=8081
NODE_ENV=production
AWS_REGION=${AWS_REGION}
SMS_EXPOSE_CODE=1
ALLOW_DEV_SHORTCUTS=1
TRIP_COMPLETION_RULES=1
# New late-return / late-extension rules apply to bookings made on or after this date (bedev: already in force).
RENTAL_POLICY_EFFECTIVE_AT=${RENTAL_POLICY_EFFECTIVE_AT:-2026-12-01}
# Redesigned transactional emails (all new templates, the return notices, and replaced plain-text emails).
# On for bedev (the new layout passed a real Pinpoint test send). Prod stays off until the release.
BRANDED_EMAILS_V2=${BRANDED_EMAILS_V2:-1}
# Bedev only: mail to qa-*@rentyourride.ca goes to this inbox, with "[to qa-guest]" in the subject.
# Set EMAIL_REDIRECT_QA_TO= (empty) when running the deploy to turn it off. The prod deploy script refuses it.
EMAIL_REDIRECT_QA_TO=${EMAIL_REDIRECT_QA_TO-okoyem@rentyourride.ca}
UPLOADS_DIR=/home/ec2-user/rentyourride-uploads
ENV
if [ -n "$STRIPE" ] && [ "$STRIPE" != "null" ]; then
  echo "STRIPE_SECRET_KEY=${STRIPE}" >> /tmp/nest-api.env
fi
if [ -n "$STRIPE_WEBHOOK" ] && [ "$STRIPE_WEBHOOK" != "null" ]; then
  echo "STRIPE_WEBHOOK_SECRET=${STRIPE_WEBHOOK}" >> /tmp/nest-api.env
fi
if [ -n "$PHONENUMBER" ] && [ "$PHONENUMBER" != "null" ]; then
  echo "PHONENUMBER=${PHONENUMBER}" >> /tmp/nest-api.env
fi
if [ -n "$VOICE_NUMBER" ] && [ "$VOICE_NUMBER" != "null" ]; then
  echo "SMS_VOICE_ORIGINATION_IDENTITY=${VOICE_NUMBER}" >> /tmp/nest-api.env
fi
if [ -n "$GEOCODE_KEY" ] && [ "$GEOCODE_KEY" != "null" ]; then
  echo "GOOGLE_GEOCODING_API_KEY=${GEOCODE_KEY}" >> /tmp/nest-api.env
fi
if [ -n "$PLACES_KEY" ] && [ "$PLACES_KEY" != "null" ]; then
  echo "GOOGLE_PLACES_API_KEY=${PLACES_KEY}" >> /tmp/nest-api.env
fi
if [ -n "$GOOGLE_OAUTH_WEB" ] && [ "$GOOGLE_OAUTH_WEB" != "null" ]; then
  echo "GOOGLE_OAUTH_WEB_CLIENT_ID=${GOOGLE_OAUTH_WEB}" >> /tmp/nest-api.env
else
  echo "GOOGLE_OAUTH_WEB_CLIENT_ID=524622562399-toivedknrhgcqcnclosv2012ss5bftrv.apps.googleusercontent.com,524622562399-sito90jpj9crnik6l14h77i3tbb1h3p8.apps.googleusercontent.com,72018389432-1u5ekal6enkntlov1q2rdjn2kij823qr.apps.googleusercontent.com" >> /tmp/nest-api.env
fi
if [ -n "$GOOGLE_OAUTH_IOS" ] && [ "$GOOGLE_OAUTH_IOS" != "null" ]; then
  echo "GOOGLE_OAUTH_IOS_CLIENT_ID=${GOOGLE_OAUTH_IOS}" >> /tmp/nest-api.env
else
  echo "GOOGLE_OAUTH_IOS_CLIENT_ID=72018389432-rb2t4cj7pda7on5rj4bigvjkipgoqp2k.apps.googleusercontent.com" >> /tmp/nest-api.env
fi
if [ -n "$APPLE_CLIENT" ] && [ "$APPLE_CLIENT" != "null" ]; then
  echo "APPLE_CLIENT_ID=${APPLE_CLIENT}" >> /tmp/nest-api.env
else
  echo "APPLE_CLIENT_ID=com.rentyourride.ios" >> /tmp/nest-api.env
fi
echo "APPLE_WEB_CLIENT_ID=com.rentyourride.web" >> /tmp/nest-api.env
if [ -n "$DIDIT_API_KEY" ] && [ "$DIDIT_API_KEY" != "null" ]; then
  echo "DIDIT_API_KEY=${DIDIT_API_KEY}" >> /tmp/nest-api.env
fi
if [ -n "$DIDIT_WEBHOOK_SECRET" ] && [ "$DIDIT_WEBHOOK_SECRET" != "null" ]; then
  echo "DIDIT_WEBHOOK_SECRET=${DIDIT_WEBHOOK_SECRET}" >> /tmp/nest-api.env
fi
if [ -n "$DIDIT_CONSOLE_TEAM" ] && [ "$DIDIT_CONSOLE_TEAM" != "null" ]; then
  echo "DIDIT_CONSOLE_TEAM=${DIDIT_CONSOLE_TEAM}" >> /tmp/nest-api.env
fi
if [ -n "$DIDIT_CONSOLE_APP" ] && [ "$DIDIT_CONSOLE_APP" != "null" ]; then
  echo "DIDIT_CONSOLE_APP=${DIDIT_CONSOLE_APP}" >> /tmp/nest-api.env
fi
if [ -n "$CRISP_WEBSITE_ID" ] && [ "$CRISP_WEBSITE_ID" != "null" ]; then
  echo "CRISP_WEBSITE_ID=${CRISP_WEBSITE_ID}" >> /tmp/nest-api.env
fi
if [ -n "$CRISP_TOKEN_ID" ] && [ "$CRISP_TOKEN_ID" != "null" ]; then
  echo "CRISP_TOKEN_ID=${CRISP_TOKEN_ID}" >> /tmp/nest-api.env
fi
if [ -n "$CRISP_TOKEN_KEY" ] && [ "$CRISP_TOKEN_KEY" != "null" ]; then
  echo "CRISP_TOKEN_KEY=${CRISP_TOKEN_KEY}" >> /tmp/nest-api.env
fi
# Email goes out through SES (no Pinpoint). The From address is a verified SES identity; the name is "Rent Your Ride".
if [ -n "$EMAIL_FROM" ] && [ "$EMAIL_FROM" != "null" ]; then
  echo "EMAIL_FROM_ADDRESS=${EMAIL_FROM}" >> /tmp/nest-api.env
else
  echo "EMAIL_FROM_ADDRESS=donotreply+dev@rentyourride.ca" >> /tmp/nest-api.env
fi
echo "EMAIL_FROM_NAME=Rent Your Ride" >> /tmp/nest-api.env
if [ -n "$ADMIN_EMAIL" ] && [ "$ADMIN_EMAIL" != "null" ] && [ "$ADMIN_EMAIL" != "none" ]; then
  echo "ADMIN_EMAIL=${ADMIN_EMAIL}" >> /tmp/nest-api.env
else
  echo "ADMIN_EMAIL=okoyem@rentyourride.ca" >> /tmp/nest-api.env
fi
if [ -n "$MAILERLITE_API_TOKEN" ] && [ "$MAILERLITE_API_TOKEN" != "null" ]; then
  echo "MAILERLITE_API_TOKEN=${MAILERLITE_API_TOKEN}" >> /tmp/nest-api.env
fi
if [ -n "$MAILERLITE_GROUP_ID" ] && [ "$MAILERLITE_GROUP_ID" != "null" ]; then
  echo "MAILERLITE_GROUP_ID=${MAILERLITE_GROUP_ID}" >> /tmp/nest-api.env
fi
for key in MIN_IOS_BUILD MIN_ANDROID_BUILD; do
  val="${!key}"
  if [ -n "$val" ] && [ "$val" != "null" ]; then
    echo "${key}=${val}" >> /tmp/nest-api.env
  fi
done
echo "ADMIN_BASE_URL=https://admindev.rentyourride.ca" >> /tmp/nest-api.env
echo "PUBLIC_WEB_ORIGIN=https://fedev.rentyourride.ca" >> /tmp/nest-api.env
chmod 600 /tmp/nest-api.env

aws s3 cp /tmp/nest-api-deploy.tgz "s3://${BUCKET}/${KEY}"
aws s3 cp /tmp/nest-api.env "s3://${BUCKET}/deploy/nest-api.env"

PARAMS=$(mktemp)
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
    "rm -rf $APP_DIR && mkdir -p $APP_DIR /tmp/nest-extract",
    "aws s3 cp s3://dev-ryrbs/deploy/nest-api-deploy.tgz /tmp/nest-api-deploy.tgz --region us-east-2",
    "aws s3 cp s3://dev-ryrbs/deploy/nest-api.env $APP_DIR/.env --region us-east-2",
    "chmod 600 $APP_DIR/.env",
    "tar -xzf /tmp/nest-api-deploy.tgz -C /tmp/nest-extract >/home/ec2-user/tmp/nest-tar.log 2>&1",
    "cp -a /tmp/nest-extract/. $APP_DIR/",
    "chown -R ec2-user:ec2-user $APP_DIR",
    "swapon --show | grep -q /swapfile || { fallocate -l 1G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile; }",
    "chown -R ec2-user:ec2-user /home/ec2-user/.nvm /home/ec2-user/.npm 2>/dev/null || true",
    "cd $APP_DIR && sudo -u ec2-user bash -lc 'export NODE_RUNTIME_VERSION=24; source /home/ec2-user/.nvm/nvm.sh && nvm install \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-install.log 2>&1 && nvm alias default \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-alias.log 2>&1 && nvm use \"$NODE_RUNTIME_VERSION\" >/home/ec2-user/tmp/nvm-use.log 2>&1 && (command -v pm2 >/dev/null || npm install -g pm2 >/home/ec2-user/tmp/pm2-install.log 2>&1) && npm ci --omit=dev --ignore-scripts > /home/ec2-user/tmp/nest-npm.log 2>&1 && npm rebuild bcrypt >> /home/ec2-user/tmp/nest-npm.log 2>&1 && test -d node_modules/@nestjs/core' || { echo NVM; tail -40 /home/ec2-user/tmp/nvm-install.log; echo NPM; tail -40 /home/ec2-user/tmp/nest-npm.log; echo PM2; tail -20 /home/ec2-user/tmp/pm2-install.log; exit 1; }",
    "tail -8 /home/ec2-user/tmp/nest-npm.log",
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
