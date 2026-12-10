# 07 · Admin dashboard: build notes (A1–A2)

Branch `admin-rebuild` (worktree `.worktrees/admin-rebuild`). Rebuilds the staff admin in `apps/admin` and retires the legacy CRA (`Admin-old` / `apps/admin-legacy` source). **Live on admindev** against **bedev**. Production cutover is **A4** (Michael's OK, Dec 9).

## A4.3 — transfer amount must match (within $0.01)

- Matching still keys on booking/extension + part — never amount alone. Among hits for the same part, prefer the transfer whose amount matches the payout row (within 1¢), so a GLC adjustment cannot steal the trip slot (RYR-F542: $405 trip vs $95 adjustment).
- Booking/part hit with a different amount → status **Amount mismatch** (red) on the Payouts tab and trip Host payout slices; shows both row and transfer amounts. Counted in Overview **Payout failed or flagged**. Never write that transfer back onto the booking/extension.
- RYR-F542 investigation (read-only, no write-back): host earnings $405 are correct (`hostReceiveTotal`); Stripe already paid `tr_…1Xej6R0u` ($405) plus GLC adjustment `tr_…17DnkaSe` ($95). Em is not owed another $405 — lifecycle was still `pending` because ids were never written back. Do not attach the $95 transfer to the $405 part.
- **Trip payout label:** trip / extension / late-cancel slices say “Trip payout …” (etc.); only after-trip charge parts say “Charges …”.
- **captureOrChargeBooking:** credit path must not refund an already-kept `booking_capture` and create another. Reuse a non-refunded capture for the same preauth; idempotency key `booking_capture_{preauthId}_{amount}`. On idempotency-key parameter mismatch: reuse the kept capture (Stripe Search + customer-list fallback) or a clear Bad Request — never a failed accept with no charge. Specs in `capture-or-charge-booking.spec.ts` (5/5). (F542 booking pointed at a later duplicate PI that Stripe refunded; the kept `pi_…URLJP…` still holds the $594.)
- **F542 prod write-back (done):** `payout_transfer_writeback_repoint` audit `d80d0aca-…`. Part 1 → `tr_…1Xej6R0u` ($405), status `paid`, no retry; `$95` `tr_…17DnkaSe` as `hostPayoutAdjustments`; PI/charge repointed to kept `pi_…1N8r4GTa` / `ch_…1gRGDpR9`.

### A4.3 deploy (production)

- Commits on `main`: `12aae9b` (amount match / Trip labels / keep capture) + `7c7fb65` (idempotency reuse / clear error + specs).
- **API first** (`AWS_PROFILE=ryr-prod npm run api:deploy:prod`), then **admin** (`AWS_PROFILE=ryr-prod npm run admin:deploy:prod`) — keeps `/var/www/html.prev`.
- `ADMIN_BOOTSTRAP_DRY_RUN` stays **on**. No other data changes in this deploy (F542 write-back already applied earlier).
- Claude checked before prod: F542 fixed; RYR-10DE / 1A3B / C768 guests paid $0; payments specs 5/5; bedev double-accept → one charge.

### Rollback (A4.3)

- **API:** on backend EC2 `i-09d2607ccc3bafef5`, redeploy the prior Nest SHA with `AWS_PROFILE=ryr-prod npm run api:deploy:prod` (no schema changes in A4.3).
- **Admin:** on admin EC2 `i-0a68bf9ea1bb7c22f`: `sudo rsync -a --delete /var/www/html.prev/ /var/www/html/`

### A4.3 follow-up — payout adjustments on trip page (bedev/admindev only)

- Trip Host payout shows `lifecycle.hostPayoutAdjustments` as **Adjustment** slices (amount, Paid · transfer id, description) — e.g. F542 `$95` `tr_…17DnkaSe`. Included in the Parts summary total. Not on production admin until Michael OK.

## A4.2 — HTML cache headers (old admin was browser cache, not a service worker)

Legacy CRA called `serviceWorker.unregister()` — the cutover issue was **stale `index.html`** (nginx sent HTML with no `Cache-Control`, so Chrome kept the old shell for `/` and `/trips`).

- Admin + website nginx: `index.html` / SPA fallback → `Cache-Control: no-cache` (ETag / Last-Modified stay). Hashed `/assets/*` → `public, max-age=31536000, immutable`.
- After each admin deploy, `rm -rf /var/www/html/static` so leftover CRA chunks cannot load against the production API (rollback still has them in `html.prev` + S3 tarball).
- Applied on **admin.rentyourride.ca**, **admindev**, and **app.rentyourride.ca** (www checked).

## A4.1 — after cutover fixes

- **Legacy service worker:** browsers that used the CRA admin still hit `/service-worker.js`, which nginx was serving as `index.html` (`try_files $uri /index.html`). Ship a real `public/service-worker.js` that `skipWaiting`s, deletes all caches, unregisters, and reloads open windows. Nginx: exact `location = /service-worker.js` (no-cache, `application/javascript`) and `location ~* \.js$ { try_files $uri =404; }` so missing JS never falls back to HTML. New admin also unregisters any SWs + clears caches on load. Deployed to **admin.rentyourride.ca** and **admindev**.
- Live chat “Last chat” → `Dec 9, 2026 · 1:22 PM` (Winnipeg), not `toLocaleString` with `p.m.`.
- Member Message in Crisp → Stripe needs info fills `$[x]` from that host’s **not-sent-yet** amount.
- Trip Message in Crisp → Send to **Guest** or **Host**.

## A4 — production cutover (Michael's OK, Dec 9)

**Shipped** on production from `main` **`6b4ae5a`** (Claude-signed `c82f050` + A4 dry-run / deploy hardening / RDS SSL migration fix). Small leftovers wait for A4.1. App `CrispSession` is not shipped. Crisp identity verification stays off. Nothing was sent to Crisp on deploy.

### Shipped results
- RDS snapshot before cutover: **`a4-pre-cutover-20261209`**
- `/v1/health` → `{"ok":true}`; boot log **`Crisp: configured`**
- Migrations applied (SQL only, `TYPEORM_SYNCHRONIZE=0`): all five below → `SQL migration complete`
- Stripe events backfill: read Stripe → inserted **164** rows into new `stripe_events` (no booking row writes)
- A4 dry-run transfer write-back: **would update 1** booking/extension row (no writes)
- A4 dry-run after-trip help → support case: **would create 0** (0 `after_trip_charges_help` messages in prod)
- Admin: https://admin.rentyourride.ca — PRODUCTION chip, API `backend.rentyourride.ca`; prior tree at `/var/www/html.prev`; S3 `admin-legacy-rollback-20261209.tgz` kept
- Website: https://app.rentyourride.ca — `/var/www/html.prev` kept

### Migrations run
1. `1764948000000-AdditiveRedesignSchema.sql`
2. `1765257600000-AdminAuditLog.sql`
3. `1765300000000-StripeEventsAndLicenseUpdatedAt.sql`
4. `1765370000000-SupportCasesStatus.sql`
5. `1765400000000-SupportCasesCrispSession.sql`

### Rollback
- **API:** on backend EC2 `i-09d2607ccc3bafef5`, redeploy prior Nest SHA with `AWS_PROFILE=ryr-prod npm run api:deploy:prod` (migrations are additive — leave columns). Snapshot restore only if needed: `a4-pre-cutover-20261209`.
- **Admin:** on admin EC2 `i-0a68bf9ea1bb7c22f`: `sudo rsync -a --delete /var/www/html.prev/ /var/www/html/` — or `AWS_PROFILE=ryr-prod bash scripts/deploy-admin-legacy-prod.sh s3://prod-ryrbs/deploy/admin-legacy-rollback-20261209.tgz`
- **Website:** on web EC2 `i-07047e7f4cfb55247`: `sudo rsync -a --delete /var/www/html.prev/ /var/www/html/`

## A3b.1 (Claude recheck of cd32f0a)

- Member Live chat: match Crisp people by `ryr_user_id` then email (and unresolved/waiting scan); count conversations; **Open in Crisp** opens the latest conversation. Creating/sending links `ryr_user_id` on the people profile.
- Message in Crisp: template picker (Licence / Stripe / Payout returned / About your trip / Blank) with context defaults; placeholders must be filled before Send; after send shows **Sent in Crisp** + conversation link and refreshes the card; admindev disables Send for non-test members.
- History: plain action labels (`Sent Crisp message · Licence check`, `Hid listing from search`, `Re-checked licence`…) and the admin’s name.
- Support Live chat tab no longer shows the leftover Report detail panel.
- Website Message us confirmation: **Case #4877**. We’ll reply in chat here, and by email at… Help “Still need help?”: We reply in chat. On-a-trip-now card uses `tripPhoto` (`coverUri`) so Quinn’s Section 3 ride image loads.

## A3b — Crisp connection (B12, SPEC §11)

- **Bedev safety:** create/send only for test accounts (`example.com`, `+test`, `qa-`); refuse others with “Crisp messages from admindev only go to test accounts”. Everything from bedev gets segment `test` and subject prefix `[TEST]`.
- **API:** `CrispService` REST (create conversation, meta, operator/user messages, list waiting/unresolved, people by `ryr_user_id` then email, 429/5xx backoff). Help → Message us creates the Crisp chat then stores `crisp_session_id` (migration `1765400000000`); Crisp failure → support@ email + case note “Crisp failed”. Admin: `GET …/crisp/conversations`, `GET/POST …/users/:id/crisp`, `GET /v1/users/me/crisp-signature` (HMAC; leave verification off in Crisp until Michael turns it on). Tokens never logged or returned to the browser.
- **Admin:** Support Live chat tab + Open Crisp inbox; case “Reply in Crisp”; member Live chat card; Message in Crisp (templates) on members/licences/payouts/trips; payouts “Send in Crisp” (Copy fallback); Overview “Crisp chats waiting” with oldest wait.
- **Website (fedev):** signed-in session segments + `session:data` (ryr_user_id, role, licence, payouts, next_trip, admin link); reset on log out. Message us already uses `POST /v1/support/cases` (now Crisp-backed).
- **App:** `CrispSession.js` / `crispChat.js` same session data — for the next app build only; not shipped in this deploy.

## A3a.2

- Help markdown (website `ArticleBody` + admin preview share `articleMarkdown.ts`): bullet lists may start without a blank line; `*italic*` renders. Spec covers the after-trip charges article body. Fedev website + admindev updated (production website with the next release).
- Payouts: **Sent** = transfer sent, not yet in the bank; **In bank** = Connect `payout.paid` after that transfer. Lifecycle `paid` alone is Sent — each row is in exactly one filter (fixes RYR-78A7 / 5523 / D96B overlap).

## A3a.1 (Claude recheck of A3a)

- Support cases: label **Case #5392** (not `RYR-5392`). After-trip Created = member ask time; sync dedupes booking + minute + message (72A8’s two 10:22 asks → one case).
- Payouts Unmatched: every transfer not on a row, including **No booking id**. Rows that already name a transfer no longer swallow a second live transfer (stale/missing id kept the slot closed).
- Help article editor: rendered markdown preview; Help topic dropdown + Summary blurb (saves `help-topic:…` the website reads); URL hint `/help/article/…` for help.
- Trip report detail: Photos always shown — thumbnails + lightbox, or **No photos**.

## A3a — Support, trip reports, Content (no Crisp yet)

- A2 leftovers: **Sent only with a transfer id** (status alone is not enough — fixes RYR-72A8 trip $130.50). Every `stripe_events` transfer lands on a payout row or **Unmatched** (claimed existing ids first so orphans stay visible). Unmatched shows trip # or “Booking not found”. Spec covers accounting.
- **Support `/support` (B5, B6):** Cases tab (status/topic filters, detail, admin note, status change audited, Reply by email). Trip reports tab (flattened `lifecycle.reports`, Mark handled → `handledAt`/`handledBy`, audited). Migration `1765370000000-SupportCasesStatus.sql` (`status`, `handled_at`, `handled_by_user_id`, `admin_note`).
- After-trip help (“The guest asked for help…”) creates/syncs support cases and shows on the trip as **Help requests**.
- Overview **New support cases** / **Trip reports unhandled** use real counts; links filter Support.
- **Content `/content`:** Help articles, Team, City requests (CSV client-side). Website `/studio` redirects to admin Content (admindev on fedev).
- Nav: Support (after Payouts), Content (after Licences). Crisp = A3b after Michael’s token.

## A2.4 (Claude recheck of 8d274e3)

- Payouts: match Stripe transfers by **metadata + description part** (trip / charges / extension / late-cancel / weekly part N) — never by amount. RYR-72A8 after-trip `tr_3Uk3I6…` ($190) no longer paints the trip row as Paid; trip stays $130.50 with its own status; extension $43.50 is its own row.
- Payouts tab lists **parts** (Trip, After-trip charges, Extension, Late cancel) and an **Unmatched transfers** panel (id, amount, time, metadata) for anything that still doesn’t attach.
- Spec covers the four bedev feed orphans Claude listed ($130.50 / $43.50 / $63.50 / $50.00) matching the right bookings by metadata, not Held $130.50 rows like RYR-7BA2.
- Trip detail Host payout shows the same part slices + summary (`Trip $130.50 + After-trip charges $190.00 + …`).
- Overview **Payouts overdue or held** links to `/payouts?tab=payouts&status=overdue_or_held` (Overdue + Held filter).

## A2.3 (Claude recheck of 99c434e)

- Licences Needs action: `syntax error at or near "."` from (1) TypeORM eating Postgres `::date` as a `:date` bind and (2) raw SQL alias `user` (Postgres reserved). Alias is now `member`; all casts are `CAST(... AS …)` + CASE-guarded; booking ends accept bedev’s decimal epoch (`1791817200000.000000`). Spec covers the bedev-shaped SQL.
- Payouts: match Stripe transfers (metadata booking/extension id + `stripe_events` / Transfers API) before classify; a matched transfer is **Sent** (id + time shown) and written back when missing. **Held** only with no transfer. Hosts with no Connect account → **No payout account**.
- Overview: **Payouts overdue or held** next to failed/flagged (same `classifyAdminPayout` + transfer match). Host payouts sent uses those transfer times.
- Listing calendar: America/Winnipeg day keys (not UTC ISO); cancelled / declined / no-show left out of Booked.
- Stripe events: plain labels (“Bank payout created/paid”, “Transfer sent”, “Account needs info: past due”); collapse `payout.updated` when it only repeats `payout.paid`.

## A2.2 (Claude recheck of f3f5e97)

- Redeployed `apps/admin` to admindev so A2.1 UI (Guest paid multi-row, Accounts Not sent yet / Stripe balance) is live.
- One `classifyAdminPayout` for Overview attention + Payouts tab. Past-due schedule with no Stripe failure → **Overdue — not sent**; Connect paused → **Held — payouts paused**; Failed only when Stripe/status failure. Cancelled / declined / no-show with nothing owed hidden (e.g. RYR-C0D3, RYR-1E70).
- Payout detail: **Status** = our line; **Stripe says** = Stripe failure reason + when.
- Licences Needs action: fixed 500 (no `addSelect`+`getManyAndCount`; single param bag for live-trip EXISTS) so the chip shows a count. Covered in `admin-a2-lists.spec.ts`.
- Licences Last update: falls back to Didit session decision time; no session → “No Didit session” and no Re-check.
- Listings: Trips = booking count per listing; detail title uses tidy name; calendar shows booked trips + blocked days.
- Recent Stripe events: Connect-scoped backfill (`stripeAccount` / account scope) on bedev test key; feed shows latest 20.

## A2.1 (Claude recheck of 7d77839)

- List endpoints: listings / payouts tab / licences no longer 500 on bedev-shaped data. Payouts list uses CASE-guarded `jsonb_array_length` (PG does not short-circuit AND). Licences `needs_action` only CASTs numeric booking end epochs (ISO strings were blowing up). Listings drop the ListingsModule inject and batch `listing_views` instead. Spec: `admin-a2-lists.spec.ts`.
- Confirm migration `1765300000000-StripeEventsAndLicenseUpdatedAt.sql` (bedev also has `TYPEORM_SYNCHRONIZE=1` for the same columns/table).
- Accounts: `requirementRows()` gives each Stripe key a plain name (Date of birth, Home address, ID document, SIN last digits…) and dedupes by label — no more 13× “Stripe needs more information”.
- Accounts columns: **Not sent yet** (scheduled RYR trip/extension payouts for that host) and **Stripe balance** (Connect available+pending).
- Recent Stripe events: one-time backfill of the last 30 days (`account.updated`, `payout.*`) into `stripe_events` on boot / empty feed; webhook keeps it current.
- Trip › Guest paid: each charge’s rate × days, trip fee, credits, and subtotal on their own rows, then Total.

## A2 — Listings, Payouts + Stripe, Licences + Didit

- **A1 leftovers:** Guest paid lines always sum to the total (Original trip + Extension each with their own trip fee/credits; RYR-72A8 unit-tested). Overview “Returns overdue” / “Awaiting inspection 24 h+” / “Licences stuck” deep-link to filtered lists (`attention=` / `group=stuck`). Photo tile labels sit under the image.
- **Listings `/listings` (B7):** Filters Draft/Listed/Snoozed/Unpublished + city/type/instant/smart/host. Columns: cover, tidy name, host, city, price, status, trips, rating, 7-day views, created. Detail: photos, settings, calendar, recent trips, guest preview link. “Hide from search” / “Show in search” (activate/deactivate) confirm + audit (`ride_hide_from_search` / `ride_show_in_search`).
- **Payouts `/payouts` (B4, B14):** Accounts tab — Connect hosts with type (red if not custom), payouts enabled, `requirementRows()` plain words, disabled reason, bank name + last 4, balance, last payout; filters Needs info · Disabled · Not custom · Past due; Stripe retrieve cached 10 min. Payouts tab — trip/extension payouts (scheduled/sent/in bank/failed/flagged), failed+flagged first, detail panel with plain failure reason / next retry / Open in Stripe. `stripe_events` written by webhook (`account.updated`, payout paid/failed/canceled…). Recent Stripe events feed. `POST …/payout-link` for existing Custom only (Copy button; Crisp in A3), audited. Overview “Stripe requirements past due” uses live cached counts.
- **Licences `/licences` (B8, B13):** Groups Needs action / In review / Not finished / Declined / Expiring in 30 days / Stuck 48h+. Age, next booked trip, last Didit update, Open in Didit. Re-check → `DiditService.reconcileUserLicense` (confirm + audit). Stores `licenseVerificationUpdatedAt` + plain decline reason. Member profile shows document type, expiry, decline reason, last update — never ID images or numbers.
- Nav: Overview, Trips, Members, Listings, Payouts, Licences.
- Migration: `1765300000000-StripeEventsAndLicenseUpdatedAt.sql` (`stripe_events`, `license_verification_updated_at`, `license_decline_reason`). Bedev uses `TYPEORM_SYNCHRONIZE=1`.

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
| B4 | `GET /v1/admin/payouts/accounts`, `GET /v1/admin/payouts`, `GET /v1/admin/payouts/events`, `POST …/payout-link` | Stripe Connect cached 10 min; trip/extension payouts; stripe_events feed; Custom-only account link |
| B7 | `GET /v1/admin/rides` (+ detail) | App status model, filters, trips, rating, 7-day views, cover; hide/show search audited |
| B8/B13 | `GET /v1/admin/licences`, `POST /v1/admin/users/:id/licence/recheck` | Grouped queue; Didit reconcile; licenseVerificationUpdatedAt + decline reason |

Also: production register rejects test-pattern emails (`@example.com`, `+test`, `qa-` local-part) so bedev/prod tests cannot create those accounts on production again.

Tests: `admin-overview-period.spec.ts`, `admin-photos.spec.ts`, `admin-booking-detail.spec.ts` (guest-paid sum), `admin-payout-status.spec.ts`, `licence-decline-reason.spec.ts`.

## Admin app (`apps/admin`)

- Shell §1: night-road side nav, top search (trip # → Trips, else Members), DEV/PRODUCTION chip, light-teal page, Carter One / Nunito, capsule controls.
- Nav through A2: Overview, Trips, Members, Listings, Payouts, Licences. Support, Content, Assisted bookings stay hidden until A3 / ship decision.
- Overview §2, Trips list + detail §3, Members list + profile §4, Listings §5, Payouts §6, Licences §8.
- Dates: `Dec 7, 2026 · 6:00 PM` (America/Winnipeg). Money: `$2,952.40`.

## Deviations / follow-ups

- Trip-reports-unhandled KPI stays `0` until A3 report handling.
- Payout-link Copy button only — Crisp “Message in Crisp” / send link in A3.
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
