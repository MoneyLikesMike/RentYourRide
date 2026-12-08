# W5 · Hosting — build notes

## Production Express cleanup (Dec 8, 2026)

Double-submit of Express onboarding (before Custom-only) left two unused incomplete Express accounts. Hosts were linked to the incomplete ones; we relinked them to the accounts they finished.

| Host | User id | Was (incomplete, unused) | Now (completed) |
|---|---|---|---|
| Eazy Rental (`eazyrentalltd@gmail.com`) | `8020422e-f2ff-4b88-8f82-4966287dd85f` | `acct_1UiNczBrMk7r1ZVL` | `acct_1UiNcxBEpegoPceX` |
| Mashour (`mashouralrfai@gmail.com`) | `3f8b2d32-9d92-4995-8be4-6609ec1a6f63` | `acct_1UjZiWBrwbfRcNwC` | `acct_1UjZiUBfOb5FuhuB` |

**Unused Express accounts left in Stripe (do not delete without Michael):**

- `acct_1UiNczBrMk7r1ZVL` — Eazy incomplete twin; $0 balance, 0 payouts
- `acct_1UjZiWBrwbfRcNwC` — Mashour incomplete twin; $0 balance, 0 payouts

After switch, `GET /v1/payouts/account-status` for both: `express: true`, `detailsSubmitted: true`, `payoutsEnabled: true`.

Reconfirmed Dec 8: both hosts still `payoutsEnabled: true` / `detailsSubmitted: true` / `express: true` (Eazy bank ·1178, Mashour bank ·6688).

## Connect/setup double-submit lock (step 4)

- **API** (`payouts.service` `submitPayoutDetails`): `pg_advisory_xact_lock` per user + Stripe idempotency key `connect-setup:${userId}`. Unit test `connect-setup-lock.spec.ts`.
- **Web** (`GetPaidForm`): busy guard disables double submit.
- **Bedev:** deployed; parallel `POST /v1/payouts/connect/setup` → **one** Custom account (`PASS_ONE_ACCOUNT true`). Test user + Stripe acct cleaned up.
- **Production (Dec 8):** API lock + idempotency on `backend.rentyourride.ca` (health 200; dist has `pg_advisory_xact_lock` + `connect-setup:${userId}`). Web busy-guard on www/app (`Saving…` in live bundle). Unfinished W5 **not** shipped to prod.

## W5 build progress (fedev)

Ready for Claude live QA on **fedev** (not production):

| Route | Status |
|---|---|
| `/hosting` Your rides | Done — banners, earned card, ride cards, publish draft |
| `/hosting/rides/:id` Manage | Done — snooze, stats, edit rows → 8-step wizard, remove |
| `/hosting/payouts` | Done — cards, earnings bars, recent, setup/failed banners, Get Paid gate |
| `/hosting/payouts/:id` | Done — amount, trips, adjustments, returned |
| `/hosting/payouts/setup` | Done — requirements rows + Continue with Stripe / Get Paid form |
| `/hosting/payouts/settings` | Done — bank, weekly schedule toggle, tax, details |
| `/hosting/payouts/tax` | Done — SIN + optional GST/HST |
| `/hosting/payouts/bank` | Done — CA bank replace form |
| `/hosting/calendar` | Done — ride switcher, month grid, tap to block/unblock |
| `/hosting/messages` | Done — auto-message toggles/text + saved replies CRUD |
| `/list-your-ride` | In progress — 8-step shell live (see W5.1) |

Still open after W5.1: WebListFinish preview/publish polish, guided photo stencils + reorder polish, smart-price suggest API wiring on Price step.

## W5.1 — Claude live-walk fixes (Dec 8, 2026)

Fedev-only. Branch `web-redesign`. Claude walked as Dana; this pass fixes the high items before recheck.

1. **Automatic messages** — Map app trigger keys (`booked`, `day_before`, `before_return`, `after_checkout`) with defaults when null; four triggers + timings + token chips. Dirty save only (`changedAutoMessages`); loading then saving with no edits sends nothing (unit test). Saved replies: Edit via PATCH. API PUT/PATCH returns full host settings.
2. **Calendar** — Rebuilt on `GET /v1/host/listings/:id/calendar?month=`: day prices, booked bars with guest first name, blocked/past, same-day turnover when `turnoverMinutes` set, legend, day panel, Coming up, drag-to-block, Away for a while? → Manage snooze.
3. **Ride photos** — Cover via `listingPhotoUrl` → `resolveAvatarUrl` (same helper as listing cards) on Your rides, Manage header, calendar chips.
4. **Payouts list** — Date, guest names · trip count, amount, status pill (On the way / In your bank / Returned). Hide `week-*` and `balance` rows. Summary API enriches Stripe payouts with guests/tripCount/label.
5. **Payout detail** — Timeline (trips ended → sent → in your bank), trip breakdown (rate × days, −25% fee, extras/delivery, after-trip, You earned), payout total, “Payout didn't arrive?”, payout ID small at bottom only.
6. **Your rides** — Banner uses `waitingAmount` (matches Payouts next/waiting, not on-the-way) + Finish setup. Requests to answer + Upcoming trips cards. Sort Listed → Snoozed → Unpublished → Drafts. Year Make Model via `rideLabel`. Money with commas (`formatCadMoney`).
7. **8-step wizard** — `/list-your-ride` now uses `ListRideWizardPage` (rail + preview + phone step header). Steps: Your ride, Photos, Describe, Price, Extras, Hours, How guests book, Get paid. Saves `draftStep` + hosting fields. Legacy 6-step kept at `/list-your-ride-legacy`.

**Deploy:** web → fedev (`npm run web:deploy:testing`); API payout summary enrichment → bedev (`npm run api:deploy:dev`) so Dana’s guest labels resolve.
