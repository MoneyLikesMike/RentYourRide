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

## W5.2 — Claude live recheck fixes (Dec 8, 2026)

Fedev-only. Branch `web-redesign`. After W5.1, Claude (as Dana) found photos still blank and the wizard appearing to save on open with wrong Price values.

1. **URGENT — wizard never saves on open** — `ListRideWizardPage` only calls `persistIfNeeded` from Continue / Save and exit. Dirty check via `changedListingFields` / `isDraftDirty` (same rule as Automatic messages). `listingToDraft` null-safe for smartPricing min/max and hours; salvage checkbox starts **unticked** (`neverHadSalvageTitle === true` only). Unit tests: open each of 8 steps on an existing listing fingerprint → leave with no edits → patch body is null; null floor/ceiling stay empty.
2. **Wizard layout** — `/list-your-ride` and `/list-your-ride/:id/:step` use `PageShell` (new site header), left step rail, Saved as you go / Save and exit, phone “Step N of 8”, live preview card. Not ProfileLayout.
3. **Step 1** — VIN Found card + already-listed error, “Where do I find my VIN?”, type tiles, odometer chips, pickup Places + map iframe + approximate-area note; salvage unticked by default.
4. **Ride photos** — Host `toDetailDto` now returns `orderPhotosForGuests(...)` (same as public listing). Web hosting cards still use `listingPhotoUrl` → `resolveAvatarUrl`. Needs **API deploy to bedev**.
5. **Upcoming / Coming up** — Your rides count = today + on-the-road + week + later from `splitHostUpcoming` (skips past/cancelled/declined). Calendar Coming up = trips with `end >= today`.
6. **Recent payouts** — If `pendingAmount` > 0 and Stripe has no in-transit row yet, inject an “On the way” row so $347-style payouts appear in Recent.
7. **Payout detail extensions** — Partial trip transfers labelled **Trip extension** with rate × days + fee breakdown (`payouts.service`).
8. **Names** — `rideLabel` title-cases Year Make Model; empty draft → “New ride” (not “Your ride”).
9. **Calendar** — Removed stray drag tick “0”; guest name repeats at Monday week-start when a trip spans weeks.
10. **Wizard continue** — Guided photo stencils + reorder, smart-price suggest on Price step, Finish notes + preview.

**Deploy:** web → fedev (`npm run web:deploy:testing`); API host photos + payout extension labels → bedev (`npm run api:deploy:dev`).

## W5.3 — Wizard live-walk fixes (Dec 8, 2026)

Fedev-only. Claude walked the 8-step wizard as Dana.

1. **Profile photo gate** — Check avatar when the wizard opens. Missing photo shows a Step 1 card with link to `/profile/personal-info?return=…` (returns after upload). Save errors render next to Back/Continue, not only at the top.
2. **Responsive** — Desktop rail/preview from **1200px**. Below that: phone step header + page margins. Wizard uses `PageShell` without the bottom tab bar; footer is sticky so Back/Continue stay clear.
3. **Step rail ticks** — Tick only when the step is content-complete and within `draftStep` (photos need 6 guided). Same rule as “N of 8 steps done”.
4. **Photos Continue** — Requires all 6 guided photos before advancing.
5. **Get paid** — Uses real payout/requirements state. Unfinished setup shows Finish setup (not “Payouts ready”). Step 8 Continue → Preview.
6. **Host preview** — `/hosting/rides/:id/preview` via `GET /v1/host/listings/:id/preview`: yellow “Preview · what guests see”, Edit links, no check-in/out, price + Publish → Verify → You’re live.
7. **Price** — “Smart · 10%”, km chip from listing (`200 km/day` → `200 km`), How it works dialog, Similar… line when smart is off. Your rides smart range uses the same suggest `rangeLow`/`rangeHigh`.
8. **Hours** — Read-only mini month calendar above Open calendar. Defaults stay 30 min notice / 2 h turnover for new drafts.
9. **Preview card** — Year Make Model (or listing name), title-cased type (Sedan).

**W5.2 confirm (still on fedev):** hosting photos via `orderPhotosForGuests`, Upcoming = in-progress/future only, on-the-way row in Recent payouts, extension payout labels.

**Deploy:** web → fedev; no API change required for W5.3 (preview endpoint already on bedev).

## W5.4 — Wizard recheck fixes (Dec 8, 2026)

Fedev-only. Claude rechecked the wizard as Dana after W5.3.

1. **Get paid (step 8)** — Removed the legacy `GetPaidGate` “Ready to start earning?” block. Wizard only shows WebPayoutStates: no account → Continue to Get paid (`/hosting/payouts/setup`); needs info → Finish setup; ready → Payouts ready. No `POST /connect/onboarding-link` from the wizard.
2. **Host preview** — `/hosting/rides/:id/preview` renders the W2 listing layout (gallery, facts, features, km/extras, discounts, host card, map). Yellow pill + Edit links. No check-in/out instructions. Publish disabled until every step is complete, with linked missing items (“Add 6 photos”, “Finish Get paid”, …).
3. **Names** — Host-typed titles stay as written. Only VIN year/make/model are tidied (ACURA → Acura). Same `rideName` / `rideLabel` on wizard preview, Your rides, Manage, calendar, preview. “New ride” only when empty.
4. **Steps done** — Your rides “N of 8” uses `countWizardStepsDone` (same content + draftStep tick rule as the rail).
5. **Price** — Weekly/monthly read-only “Smart · 10%” / “Smart · 25%”. Below-agency % lives in How it works only.
6. **Recent payouts** — Synthetic on-the-way row uses guest names + trip count when available (not “Ending 6789”).
7. **Photos Continue** — Error title “Add all 6 guided photos” (not “Couldn’t save”).

**Deploy:** web → fedev.

## W5.5 — Preview / name recheck fixes (Dec 8, 2026)

Fedev-only. Claude rechecked preview as Dana after W5.4.

1. **Preview title line** — A draft / never-live ride shows **New**, not the host’s ★ and trip totals from other rides (Walk hours check no longer shows ★ 4.8 · 12 trips).
2. **Preview km** — When `extras.kmOverageFee` is set (number or string), show “Then $0.25 for each extra km”, same as the live listing page.
3. **Finish these before you publish** — Missing list uses the same `isListingStepTicked` rule as the rail (includes “Choose how guests book” when draftStep hasn’t reached it). Get paid still appended when payouts aren’t ready.
4. **Preview Pickup & drop-off** — Approximate-area map via `ListingLocationMap` (coords coerced; `withApproximateLocation` accepts numeric strings). Note that guests see an approximate area.
5. **Names** — Titles the app made from the VIN (`2003 HONDA Accord`) still get tidy Year Make Model; only host-typed titles stay as written (`rideName` + API `listingDisplayTitle`).

**Deploy:** web → fedev; API approximate-location + listing-display-title → bedev with web deploy if API ships together.

## W5.6 — Preview checklist / rating / km / type (Dec 8, 2026)

Fedev-only. Claude rechecked preview as Dana after W5.5.

1. **Finish these before you publish** — Uses the exact rail / “N of 8” tick rule (`isListingStepTicked`) with rail labels. Walk hours check lists Your ride, Photos and video, How guests book, Get paid when Describe/Price/Extras/Hours are ticked. Preview API now returns `draftStep` / `published` / `vin` / exact pickup for that check. Listed / Snoozed / Unpublished-complete rides: no checklist, no Publish — status line (“Listed · showing to guests in Winnipeg”) + Manage a ride.
2. **Preview rating** — Listing-scoped trips/reviews from bookings for that ride only (`listingTrust`). ★ and trip count for Section 3 QA Ride; **New** when that listing has 0 completed trips. Never host totals from other rides.
3. **Extra-km fee** — Preview defaults to $0.25 when `extras.kmOverageFee` is unset (same as Price step). Price step Continue always persists `kmOverageFee` (and `dailyKm`) so the draft and preview agree.
4. **Vehicle type** — App labels via `formatListingVehicleType` (SUV stays SUV, not “Suv”).

**Deploy:** web → fedev; API `toHostPreviewDto` / `listingTrust` → bedev.

## W5.7 — Preview host card / trip count / Sedan (Dec 8, 2026)

Fedev-only. Claude rechecked preview as Dana after W5.6.

1. **Host card** — Uses host totals (`hostTrust`), same as the public listing host card (★ + trips + Joined). Title “New” still gates on `listingTrips` (this ride’s completed bookings only).
2. **Title ★ / trips** — When this ride has trips, show the same hostTrust count as `/find-your-car/:id` (e.g. Section 3 QA Ride · 12 trips). Preview no longer overwrites `hostTrips` with the listing-only count.
3. **Vehicle type** — Stored `SEDAN` maps to **Sedan** (wizard TYPE_TILES), not Car. SUV stays SUV.

**Deploy:** web → fedev; API preview DTO → bedev.

## W5.8 — New-listing walk (Dec 8, 2026)

Fedev-only. Claude walked a new listing as Dana (`c887c036` · 1993 Acura Legend).

1. **Step 1 continue** — After the first create, navigate with the returned listing id to `/list-your-ride/:id/2` (don’t stay on `/list-your-ride` because `listingId` state hadn’t flushed).
2. **N of 8** — One shared tick helper (`isListingStepTicked` / `countWizardStepsDone` / rail / Your rides / preview). Get paid only counts when payouts are ready, so Photos + Get paid unfinished → **6 of 8** everywhere.
3. **Publish gate** — App rule: payouts can wait. `blockingWizardSteps` is steps 1–7 only (e.g. 6 photos). Get paid stays on the checklist as a reminder; it does not disable Publish.
4. **bedev seed** — Six guided-slot placeholder photos on listing `c887c036-f36c-4cc0-af9a-410333433f83` only (no other listings).

**Deploy:** web → fedev.

## W5.9 — Publish walk / listing trust (Dec 8, 2026)

Fedev-only. Claude walked publish on listing `c887c036` (1993 Acura Legend; unpublished again).

1. **Listing-level trust** — Public `/find-your-car/:id`, host preview, and Manage a ride stats use this ride’s completed trips + guest reviews (`listingTrustByIds`). Brand-new rides show **New** (not host ★ / trips from Section 3 QA Ride). Host totals stay on the **Hosted by** card (`hostTrips` + `hostTrustRating`). Search cards stay host-wide. **App + production today:** same host-wide trust on detail (no `listingTrips`); do not deploy this to prod until asked.
2. **You’re live chips** — Preview live phase shows **Smart pricing on** when enabled (preview DTO includes `smartPricing`).
3. **Manage summaries** — Hours treats `hours.mode === '24h'` as Open 24 hours (API shape). Price uses the same smart suggest range as the wizard / Your rides (`suggestLow`/`suggestHigh`), not the week’s `dailyPrices`.
4. **Step rail** — After unpublish (`draftStep` null), ticks come from the shared completeness helper for draft / unpublished / snoozed / listed — not “only Get paid”.

**Deploy:** web → fedev; API listing trust + preview `smartPricing` → bedev with web.

## W5.10 — Rail Get paid + W2 type label (Dec 8, 2026)

Fedev-first, then production with W5.

1. **Get paid rail tick** — Wizard `payoutReady` matches Your rides / preview: Stripe account ready **and** no open requirements (`currentlyDue` / `pastDue` / needed rows / paused). Dana’s unfinished payouts no longer tick Get paid on the Acura rail.
2. **W2 listing type** — Public listing facts use `formatListingVehicleType` (SUV stays SUV, SEDAN → Sedan), same as preview.

5. **Search cards** — `/find-your-car` list (and map card subline) use listing-scoped trips/rating from search (`listingTrips` + listing `guestReviews`/`hostRating`). Match detail (“1 trip”, not host “5 trips”; **New** when this ride has none). `hostTrips` stays host-wide for the home New hosts strip.
6. **Page & prerender title** — VIN titles tidy like the heading (make only; **XL** stays XL). `PageMeta` and prerender use the same tidy rule — “2019 Hyundai Santa Fe XL”, not “Santa Fe Xl”.
7. **No reviews copy** — “[Host] is new to Rent Your Ride” only when the host has 0 completed trips; otherwise “This ride has no reviews yet.”

**Deploy:** web → fedev; API search listing trust + title tidy → bedev with web. Production only on Michael’s OK.

## Production cutover (W5, Dec 8, 2026)

Michael OK. Same order as W6: production API first, then production web. Includes listing-level trust fields, host trust rating, payout guest labels, calendar, auto-message keys, connect setup lock, W5 hosting UI.

## Next app build

- **Listing-level rating / trips / reviews on VehicleDetail** — API now returns `listingTrips`, listing-scoped `guestReviews` / `hostRating`, plus `hostTrips` + `hostTrustRating` for the Hosted by card. App still paints host-wide on the title line; match web (New when this ride has none; host totals only under Hosted by).

## W5.11 — Model codes + footer Payouts (Dec 8, 2026)

Fedev first; production with the next change.

1. **Model codes** — Hyphen codes keep letter parts upper on cards, titles, listing pages and prerender (**CX-90**, not Cx-90). Same tidy rule as trims (make only).
2. **Footer Payouts** — Host column link goes to `/hosting/payouts` (was `/profile/trips/payouts`).

**Deploy:** web → fedev; API title tidy → bedev with web.

## Design fidelity (Dec 8, 2026)

Cross-cutting board match for backgrounds, side menu, header tabs, trips segmented control, Your rides grid, auto messages, marketing intro bands, etc. See `../BUILD-NOTES.md` and `../DESIGN-FIDELITY.md`. **Fedev only** — Claude live board pass before production.

## Design fidelity round 2 (Dec 8, 2026)

Marketing full-bleed teal bands, About car photo, auto-message preview editor, Calendar 3-col + day fills, host trips cards/actions, compact guest Upcoming/Past. Details in `../BUILD-NOTES.md`. **Fedev only.**
