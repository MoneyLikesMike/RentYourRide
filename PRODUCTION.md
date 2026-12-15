# Production go-live runbook

Replace the legacy iOS app **in place** on the existing App Store listing. Users keep the same app install; the new binary talks to the new Nest API on `backend.rentyourride.ca`.

## Your three requirements

### 1. Same App Store listing (no metadata changes)

| Item | Value |
|------|-------|
| **Bundle ID** | `com.rentyourride.ios` (same as live legacy app) |
| **App Store Connect app** | Existing listing (App ID `1495074000`) |
| **Team ID** | `Z6M4WNBW2P` |
| **New app version** | `3.0.3` (build ≥ 21 for App Store release) |

Because the bundle ID matches the live app, you **submit an update** to the existing app — do **not** create a new App Store Connect app and do **not** change screenshots, description, keywords, or pricing.

In App Store Connect → your existing **RentYourRide** app → add the new build → submit for review. Leave all store metadata unchanged.

### 2. Legacy users must keep working

You’ve indicated migrated users are already in the **new** Postgres (`users` table on the production database). Before flipping traffic, verify:

| Check | How |
|-------|-----|
| User count sanity | Compare legacy `"user"` row count vs new `users` count |
| Email/password login | Log in as 2–3 real accounts on bedev, then prod after cutover |
| Google / Apple sign-in | Same bundle ID + client IDs → existing OAuth users should match on `google_sub` / `apple_sub` |
| Facebook-only legacy users | No Facebook login in new app — run password-reset outreach if any remain (`apps/api/scripts/send-migration-password-reset.mjs`) |
| Active bookings / listings | Spot-check a few UUIDs exist in new `bookings` / `listings` |
| Stripe | `stripe_customer_id` / Connect IDs present for paying users |
| Profile photos | Upload paths resolve (`UPLOADS_DIR` on prod EC2 or S3) |

**Auth continuity:** Existing users who update from the App Store get the new app binary. They do **not** need new accounts if their row exists in the new `users` table with the same email / OAuth subject.

### 3. Production admin → new API (like admindev → bedev)

| Environment | Admin URL | API URL |
|-------------|-----------|---------|
| Dev (today) | `https://admindev.rentyourride.ca` | `https://bedev.rentyourride.ca` |
| **Production (target)** | `https://admin.rentyourride.ca` | `https://backend.rentyourride.ca` |

Deploy `apps/admin` with `VITE_API_ORIGIN=https://backend.rentyourride.ca` to the prod admin bucket (`prod-ryrbs-admin`). See [Deploy admin](#4-deploy-admin-dashboard) below.

---

## Architecture after cutover

```
iOS App (3.0.3)  ──►  backend.rentyourride.ca/v1/*  ──►  Nest API (EC2 :8081)
admin.rentyourride.ca  ──►  same Nest API (/v1/admin/*, /v1/auth/admin/login)
```

Legacy Node backend on `:8080` stays running during transition. ALB routes **only** `/v1/*` on `backend.rentyourride.ca` to Nest (same pattern as bedev today).

---

## Cutover order (do not skip steps)

### Phase A — Production API (backend)

**Prerequisites**

- AWS CLI profile `ryr-prod` (account `148761673904`, region `us-east-2`)
- `ryr-prod-secrets` in Secrets Manager contains prod `DATABASE_URL`, `JWT_SECRET`, Stripe **live** keys, Didit prod webhook URL, etc.
- Prod EC2 instance ID (tag `ryr-prod-backend`):

  ```bash
  aws ec2 describe-instances --profile ryr-prod --region us-east-2 \
    --filters "Name=tag:Name,Values=*ryr-prod-backend*" "Name=instance-state-name,Values=running" \
    --query 'Reservations[].Instances[].InstanceId' --output text
  ```

**Deploy Nest to prod EC2**

Never `export AWS_PROFILE` in your shell: a leftover prod profile once pointed a dev deploy at prod. The deploy
scripts ignore the ambient `AWS_PROFILE`; prod scripts need `RYR_AWS_PROFILE=ryr-prod` on the command line.

```bash
BACKEND_INSTANCE_ID=i-xxxxxxxx RYR_AWS_PROFILE=ryr-prod npm run api:deploy:prod   # id from command above
```

**Wire ALB** (`backend.rentyourride.ca` + `/v1/*` → Nest :8081):

```bash
BACKEND_INSTANCE_ID=i-xxxxxxxx RYR_AWS_PROFILE=ryr-prod bash apps/api/scripts/setup-prod-alb.sh
```

**Verify**

```bash
curl -s https://backend.rentyourride.ca/v1/health
# expect: {"ok":true}
```

**Prod API env must NOT include**

- `TYPEORM_SYNCHRONIZE=1` (schema changes need migrations, not auto-sync)
- `SMS_EXPOSE_CODE=1` (dev-only OTP leak)

**Register / update third-party webhooks for prod**

- Didit webhook → `https://backend.rentyourride.ca/v1/didit/webhook`
- Stripe webhook → prod endpoint on Nest
- Google Places API key — restrict to prod EC2 egress IP(s)
- Email: SES only (no Pinpoint). Sender `Rent Your Ride <donotreply@rentyourride.ca>`; the instance role needs `ses:SendEmail` and `ses:ApplyTrackingConfigurationOverrides` (set in CDK, `infra/cdk/core`)

---

### Phase B — Production admin

```bash
RYR_AWS_PROFILE=ryr-prod npm run admin:deploy:prod
```

Open `https://admin.rentyourride.ca`, sign in with an `admin` role user (`POST /v1/auth/admin/login`).

> **Note:** Production admin currently serves the **legacy** `Admin-old` UI (same look as `admindev`), pointed at Nest (`backend.rentyourride.ca`). Redeploy with `npm run admin:deploy:legacy:prod`. The modern `apps/admin` rewrite is incomplete (Members only; Trips/Validation stubs) — use `npm run admin:deploy:prod` only when parity is ready.

---

### Phase C — Production iOS build

**1. Point mobile app at production API**

In `app.json`:

```json
"useDevApi": false,
"apiUrl": "https://backend.rentyourride.ca"
```

In `eas.json` → `build.production.env`:

```json
"EXPO_PUBLIC_API_URL": "https://backend.rentyourride.ca"
```

Ensure `.env` has **live** `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` (not test).

**2. Bump build number** (App Store Connect requires a new build integer each upload).

**3. Archive and upload**

```bash
FORCE_ARCHIVE=1 npm run ios:testflight:upload
```

Or EAS:

```bash
npm run eas:build:ios
npm run eas:submit:ios
```

**4. App Store Connect**

- Select existing **RentYourRide** app (bundle `com.rentyourride.ios`)
- Add build → **do not edit** description, screenshots, or keywords
- Submit for review
- Release manually or automatically after approval

---

### Phase D — Post-launch

- Monitor `pm2 logs ryr-nest-api` on prod EC2
- Watch Stripe / Didit dashboards for errors
- Keep legacy backend running 1–2 weeks as rollback; then decommission ALB default route to legacy if stable
- Optional: email blast / in-app notice for Facebook-only users to set a password

---

## Environment reference

| | Dev | Production |
|--|-----|------------|
| API | `https://bedev.rentyourride.ca` | `https://backend.rentyourride.ca` |
| Admin | `https://admindev.rentyourride.ca` | `https://admin.rentyourride.ca` |
| Website | `https://fedev.rentyourride.ca` | `https://app.rentyourride.ca` |
| AWS profile | `dev` | `ryr-prod` |
| Secrets | `ryr-dev-secrets` | `ryr-prod-secrets` |
| S3 deploy bucket | `dev-ryrbs` | `prod-ryrbs` |
| Admin S3 bucket | (admindev pipeline) | `prod-ryrbs-admin` |
| Nest port on EC2 | `8081` | `8081` |
| PM2 process | `ryr-nest-api` | `ryr-nest-api` |

---

## Rollback

1. **Mobile:** Re-release previous legacy build from App Store Connect (if still available) or hotfix `useDevApi: true` is **not** acceptable for prod users — keep previous IPA ready.
2. **ALB:** Remove `/v1/*` Nest rule so `backend.rentyourride.ca` routes entirely to legacy `:8080`.
3. **Admin:** Redeploy legacy `Admin-old` build to `prod-ryrbs-admin` pointing at legacy API.

---

## Scripts added in this repo

| Command | Purpose |
|---------|---------|
| `npm run api:deploy:prod` | Deploy Nest API to prod EC2 |
| `bash apps/api/scripts/setup-prod-alb.sh` | ALB `/v1/*` routing on `backend.rentyourride.ca` |
| `npm run admin:deploy:prod` | Build + S3 sync admin to `admin.rentyourride.ca` |
| `npm run web:deploy:testing` | Build + deploy website to `fedev.rentyourride.ca` (bedev API) |
| `npm run web:deploy:production` | Build + deploy website to `app.rentyourride.ca` (prod API + live Stripe) |

---

## Current status (before cutover)

- Mobile + EAS **still point at bedev** (`useDevApi: true` in `app.json`) — intentional until Phase A completes.
- `TESTFLIGHT.md` is outdated (wrong bundle ID / version); use this doc and `app.json` instead.
- Android (`com.rentyourrideca` on Play Store) is **out of scope** for this iOS cutover unless separately planned.


---

## Prod release order (email release)

Nothing here runs until the owner says "go". Test emails only go to okoyem@rentyourride.ca.

1. **Merge** the branch.
2. **CDK IAM, via the reviewed change set** (CoreStack, steps below). Do not run a plain `cdk deploy`.
3. **API with SES** (`apps/api/scripts/deploy-prod-ec2.sh`; sets `EMAIL_FROM_ADDRESS` / `EMAIL_FROM_NAME`, no Pinpoint email).
   Send one test email to okoyem@ and confirm it arrives from "Rent Your Ride".
4. **Web**.
5. **App**.
6. **Delete `RyrSendOtpSms` and `RyrOpsSmsSpendRead`** (hand-added inline policies on the prod instance role) after confirming
   OTP and ops SMS sends work with the CDK-owned statements.

Pinpoint cleanup (app, email channel, template stacks, mobiletargeting grants) is a separate commit after this release.

### Step 2 in detail: CoreStack on prod

`infra/cdk/core`. The instance role gets, from CDK: `ses:SendEmail` on the domain and the From-address identity,
`ses:ApplyTrackingConfigurationOverrides` on `*` (IAM has no resource scope for it), `sms-voice:SendTextMessage`, and the
ops SMS-spend read statements.

What changed in CDK so that it matches what already runs (no behaviour change):

- **Jump box AMI is pinned** per environment in `lib/constructs/postgresql.ts` (`JUMPBOX_AMI`): dev `ami-007d8aa8826948c8a`,
  prod `ami-074530ec0acc5c63b`. It used to resolve the latest AMI on every update, which replaced the bedev jump box on
  2026-12-14. To move to a newer image, change the id on purpose, review the change set (it shows a replacement of the
  jump box), then update the instance id in `db:tunnel` (`apps/api/package.json`).
- **Backend rule** `backend.rentyourride.ca` + `/v1/*` forwards to the existing target group `ryr-nest-api-<env>-8081`
  (`NEST_API_TARGET_GROUP_ARN` in `lib/constructs/alb.ts`).
- **EC2 security group** has the port 8081 rule "Nest API from ALB" (source: the ELB security group), in `core-stack.ts`.
- **Port 80 rules** carry the description "HTTP redirect to HTTPS".
- **Redis subnet group name is left as is** (`RYRRedisSubnetGroup-<env>`). ElastiCache stores it in lower case; the property
  cannot be updated in place, so changing the template to match would make CloudFormation replace the group.
- bedev has all of this deployed and imported (listener on port 80, the 8081 rule and the backend rule are now in the stack;
  the `skipHttpRedirect` flag is gone).

**Done on prod, 2026-12-14 (infra step only):** one change set containing only the instance-role policy
(`RYRCodeDeployInstanceProfileDefaultPolicy...`: `SesSendFromRentYourRide`, `SesPerMessageTrackingOverride`,
`SmsSendText`, `OpsSmsSpendRead`) and the jump box AMI pin (stored in the template, no instance entry). The template for
that run kept the backend listener rule, the ELB security group and `CDKMetadata` exactly as stored. The listener rules,
security groups and jump box were compared before and after and are identical. `RyrSendOtpSms` / `RyrOpsSmsSpendRead`
are still there (delete after the API release). Pre-state is in `/tmp/ryr-prod-pre/` (not in the repo).

**Do not run a plain `cdk deploy CoreStack` on prod yet.** The code is ahead of the stored template in three places (below).
A full deploy would Modify the live backend rule and re-apply the port-80 rules. Any prod change set must be built from a
template where those three are kept as stored, until the plan below has been run.

### Plan (not run): bring the three hand-made pieces under CDK without touching them live

Principle: a CloudFormation `Modify` on the backend rule is never acceptable while the stored template still names the old
target group `CoreSt-RYRAL-TVEX5JIDDQ1V`. If that update failed or was rolled back, CloudFormation would put the old target
group back on `backend.rentyourride.ca` priority 1 and the prod API would return 502. So the rule is removed from the
stack with Retain and imported back with its exact live properties, never modified.

Rules for every step: build the change set first, read `describe-change-set` (with `--include-property-values`), and
execute only if it contains exactly the entries listed. Save `describe-rules` / `describe-security-group-rules` before and
compare after. Run the health URLs in `/tmp/ryr-prod-pre/health.sh` (backend `/v1/health`, `/v1/app/config`, www, app,
admin, http redirect) before and after each step.

**A. Backend listener rule** (`RYRALBSetupRYRALBListenerBackendAppRuleE80B4EEC`)

1. Save the live rule (`aws elbv2 describe-rules`, priority 1): path-pattern `/v1/*`, host `backend.rentyourride.ca`,
   forward to `ryr-nest-api-prod-8081/51cdaa8d098310c4`.
2. Update 1: stored template + `DeletionPolicy: Retain` and `UpdateReplacePolicy: Retain` on the rule. Expected: one
   entry, the rule, with no `Properties` change (metadata only). If any property shows, stop.
3. Update 2: the same template with the rule resource removed. Expected: one entry, `Remove` of the rule. With Retain the
   rule stays live. Confirm with `describe-rules` that priority 1 is unchanged and `/v1/health` still returns 200.
4. Import: stored template + the rule written with the live properties above (condition order as live: path-pattern,
   then host), `DeletionPolicy: Retain`, identifier = the live `RuleArn`. Expected: exactly one `Import`. The properties
   in the import template must equal the live rule, or CloudFormation will treat the import as a modification.
5. `cdk diff`: empty except the Retain policies. Then remove the Retain policies in one update that changes nothing else.

**B. Port 8081 security group rule** (not in the stored template at all, so no Retain step)

1. Import: stored template + `RYRDBSetupEC2SecurityGroupfromCoreStackRYRALBSetupELBSecurityGroupD6F054788081079ABF29`
   with `DeletionPolicy: Retain`, identifier = rule id `sgr-096b0b28bac3c51b2` (re-check with
   `describe-security-group-rules`). The AMI pin is already stored, so the import is no longer blocked. Expected: one `Import`.
2. Remove the Retain policy in a metadata-only update.

**C. Port-80 rule descriptions** (inline rules in the ELB security group; they cannot be imported)

Changing an inline rule description makes CloudFormation revoke and re-authorize that rule, which can drop port 80 for a
moment. To avoid touching the rules: change the *live* descriptions to the stored ones in place instead, and drop the custom
description from `alb.ts` so code equals the stored template.

1. `aws ec2 update-security-group-rule-descriptions-ingress` on the ELB group for `0.0.0.0/0:80` and `::/0:80` back to
   `from 0.0.0.0/0:80` and `from ::/0:80` (this edits the description only; the rules stay in place).
2. Remove the `"HTTP redirect to HTTPS"` descriptions in `lib/constructs/alb.ts` (bedev gets one revoke/re-add of its two
   port-80 rules on its next deploy).
3. Prod diff then shows no change on the ELB security group.

After A to C, `cdk diff` against prod should be empty (metadata aside), and a plain `cdk deploy` is safe again.

If a stack ends in `UPDATE_ROLLBACK_FAILED` for a listener rule that "was not found", the stack recorded a rule that was
since deleted by hand: `continue-update-rollback --resources-to-skip <rule>`, remove the resource, import the real rule.
(That is what happened on bedev, 2026-12-14; prod's recorded rule `.../4dd25fa733e84d26` exists and is the live rule.)

Still outside CDK on both accounts (hand-made, not touched): listener rules for priorities 4 to 8 on prod (apex / www /
.com redirects) and 5 and 15 on bedev, the bedev RDS security group 5432 rule, hand-added inline policies on the prod
instance role until step 6 above.
