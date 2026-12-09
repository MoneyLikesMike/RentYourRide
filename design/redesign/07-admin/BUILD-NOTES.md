# 07 · Admin dashboard: build notes (A1)

Branch `admin-rebuild` (worktree `.worktrees/admin-rebuild`). Rebuilds the staff admin in `apps/admin` and retires the legacy CRA (`Admin-old` / `apps/admin-legacy` source). **Live on admindev** (2026-12-09) against **bedev**. Production admin is unchanged until Michael's A4 OK.

## A1.3 (Claude recheck on RYR-CFE5 / RYR-72A8)

- Timeline fills host/guest check-in, trip started, guest ended, host return from readings.`at` and photo URL timestamps when lifecycle keys are missing (72A8 shape unit-tested).
- Photo tiles: step name + who + time; guest tabs label Guest; lightbox fits the screen with step/who/time and ←/→.
- Readings: Fuel and Odometer rows with guest/host side by side; red warning when return km is lower (CFE5 −2,582 km).
- Car type acronyms stay upper (SUV / RAM / BMW), not “Suv”.
- Host payout plain words (“Paid Dec 4 · tr_…”, “Scheduled …”, “Charges payout failed — retrying …”).
- Guest paid splits Original trip vs Extension when `extensionTotal` is present (72A8 Stripe: original PI $102.60 + extension PI $63.80 = $166.40).
- Automatic conversation messages show as “Rent Your Ride”.
- Overview: whole Needs-attention row is a link; listing activity says created vs published; chart days “Dec 2” and include today.

## A1.2 (Claude live recheck fixes)

- Readings: guestCheckIn/Return first then host*; show both rows; `20,000 km` + fuel diff (`½ tank less`).
- Timeline uses app keys (`tripStartedAt`, `guestEndedAt`, `hostReturnEndedAt`, `hostCheckoutTripEndedAt`); inspection = after-trip charges sent / no charges; paymentCaptured / declined / cancelled / no-show / hostTransferred; unit test with a real lifecycle shape.
- Photos without a URL (QA `{id:'qa-check-in'}`) never render; verify on **RYR-CFE5** (bedev: host+guest check-in and return URLs) or **RYR-72A8** (completed, guest+host check-in + guest return).
- Agreement: host/guest signer name, time, terms version.
- Conversation: message list (B3), not the raw conversation id.
- Extensions: coerce `previousEndMs`/`newEndMs` strings → epoch ms so old→new dates show.
- Cancellation card only for cancelled / declined / no-show.
- Payment method: if snapshot lacks brand/last4, load from Stripe PaymentIntent PM and cache on the booking (`Visa •••• 0341`).
- Charges: plain labels (Fuel, Late return…); refund confirm includes amount.
- Notifications: template/what was sent + channel In-app / SMS / Email / Push.
- Overview: payout attention = failed/support/retry in SQL (not pending, not cancelled); trips completed by completion time; Needs-attention rows link to filtered lists; latest activity shows date when not today + tidy car names.
- Members Trips = guest + host counts; Member › Rides hides raw id (copy icon) and links to the public listing; phone trip cards use 16px radius; car names one bracket set.

## A1.1 (Claude live fixes)

- **B1 overview 500:** `countInspectWaiting` selected `b.updated_at` so TypeORM left `updatedAt` undefined and crashed on `.getTime()`. Selects now use entity property names; attention helpers are unit-tested with bedev-like pricing rows.
- Overview Needs-attention shows every SPEC §2 row (including zeros).
- Trip detail: two-column layout that stays on-screen at 1280–1600px; full timeline; host/guest photo tabs with lightbox, times and who; readings + delta; extensions as rows (no raw JSON); guest-paid breakdown; card brand/last4 when stored; empty charges = “No extra charges”; breakdown actions only when hold is open.
- Members phone column from B9; Trips tab status/role/total/links; Rides tab Draft/Listed/Snoozed/Unpublished + city + tidy Year Make Model + cover; Activity + History (audit) tabs.
- Trip search across all statuses; `11:00 AM` times; tidy car names + thumbnail; single pagination label; trip # stays one line; phone-width trip cards.

## Rollback (before admindev deploy)

Legacy admindev static build saved as:

`s3://prod-ryrbs/deploy/admin-legacy-rollback-20261209.tgz`

`scripts/deploy-admin-legacy-prod.sh` still copies from live admindev, so restore from that tarball before any production legacy redeploy if admindev is on the new UI.

## API (bedev)

All under existing `AdminGuard` (admin role). Responses never include password/OTP/token fields, bank details, or SIN.

| ID | Endpoint | Notes |
|----|----------|--------|
| B1 | `GET /v1/admin/overview?from&to` | Winnipeg TZ range, previous-period KPIs, needs-attention counts, daily chart, latest activity |
| B2 | `GET /v1/admin/bookings` | Tabs incl. declined / no_show / all; filters + sort; `tripNumber` = `RYR-` + first 4 of id |
| B3 | `GET /v1/admin/bookings/:id/full` | Pricing, charges, extensions, credits, breakdown, cancellation, host payout, timeline, photos, readings, reports, agreement, notifyAttempts, conversation id |
| B3 | `GET /v1/admin/conversations/:id/messages` | Read-only |
| B9 | `GET /v1/admin/users` | host/guest/verified/blocked/deletion/test/signup filters; trips/rides counts; licence status |
| B9 | `GET /v1/admin/users/:id/credits` + devices | Credits ledger; devices with platform, app build, last seen |
| B10 | Photo fields | Resolved viewable URLs (same media rule as website); real `createdAt` or null — no `new Date()` fallback in `mapLifecyclePhotos` |
| B11 | `admin_audit_log` + `GET /v1/admin/audit?targetId=` | Every existing admin write audited (notes, block/unblock, verify-email, PATCH, DELETE, ride verify/activate, breakdown + after-trip refund actions) |

Also: production register rejects test-pattern emails (`@example.com`, `+test`, `qa-` local-part) so bedev/prod tests cannot create those accounts on production again.

Tests: `admin-overview-period.spec.ts` (range + compare), `admin-photos.spec.ts` (URL resolve + null times).

## Admin app (`apps/admin`)

- Shell §1: night-road side nav, top search (trip # → Trips, else Members), DEV/PRODUCTION chip, light-teal page, Carter One / Nunito, capsule controls.
- Nav for A1 only: Overview, Trips, Members. Assisted bookings, Listings, Payouts, Licences, Support, Content stay hidden until built/shipped.
- Overview §2, Trips list + detail §3, Members list + profile §4 (notes / block / unblock / verify-email / PATCH / DELETE with confirm dialogs).
- Dates: `Dec 7, 2026 · 6:00 PM` (America/Winnipeg). Money: `$2,952.40`.

## Deviations / follow-ups

- Stripe requirements past due and trip-reports-unhandled KPIs return `0` until A2/A3 wire Stripe events and report handling.
- Overview “seeded totals” coverage is unit-level (period math + photo mapping); live KPI check is on the Claude QA checklist against bedev.
- Migration `1765257600000-AdminAuditLog.sql` — bedev uses `TYPEORM_SYNCHRONIZE=1`; apply SQL explicitly on production when approved. On bedev, the older assisted-bookings `admin_audit_log` (`staff_user_id` / `entity_*`) was renamed to `assisted_admin_audit_log` so A1 could create the new table.
- Deploy helper: `scripts/deploy-admin-dev.sh` (admindev ← `apps/admin`, `VITE_API_ORIGIN=https://bedev.rentyourride.ca`).
- No production API or `admin.rentyourride.ca` deploy in A1.

## For Michael

1. **Rollback path:** `s3://prod-ryrbs/deploy/admin-legacy-rollback-20261209.tgz`
2. **Prod test accounts Dec 8** (`w5.payout.409*@example.com`, “Temp Fourohnine”): created by a prior agent registering against production during payout QA — not by Michael. Register now blocks those patterns when `NODE_ENV=production`. Do not delete without his OK.
3. **Assisted bookings** nav stays hidden until he decides (`feat/assisted-finish-booking` never merged to prod).

## Claude QA

Use the checklist in `SPEC.md` §QA on https://admindev.rentyourride.ca (bedev data). Login: admin email `okoyem@rentyourride.ca`.
