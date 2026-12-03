# Hosting — build notes

## Answer 27 — Stripe test signup (3 Dec 2026)

A Custom individual account was created in Stripe test mode with only the 13a–13b fields: Canada, `transfers` requested, MCC `7512`, product description “Renting my vehicle to guests on Rent Your Ride”, no `business_profile.url`, date of birth `1901-01-01`, address line 1 `address_full_match`, Winnipeg MB `R3C 0A1`, phone, email, terms accepted with a real IP and `service_agreement: full`, and the Canadian test bank (transit `11000`, institution `000`, account `000123456789`). No SIN and no ID document were sent.

Stripe’s response:

- `requirements.currently_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.eventually_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.past_due`: `business_profile.url`, `individual.relationship.title`
- `requirements.disabled_reason`: `requirements.past_due`
- `payouts_enabled`: false

Screens 13a–13d were not built. Those two fields are due at signup, which is more than answers 18–23 and 27 allow the form to collect.

## Answer 28 — signup fields filled in (3 Dec 2026)

A second test Custom individual account was created with the same 13a–13b fields, plus `business_profile.url` `https://rentyourride.ca` and `individual.relationship.title` `Owner`. The product description stayed. No SIN and no ID document were sent.

Stripe’s response:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.disabled_reason`: `requirements.pending_verification`
- `payouts_enabled`: false

Nothing is currently due. Payouts stay off while Stripe finishes that verification. The website has no public host page, so the URL is `https://rentyourride.ca` until the host’s first listing is published, then `https://rentyourride.ca/find-your-car/<id>`. Individuals are titled Owner. A business uses the title from Your role.

Checked again the same morning, once verification had finished:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: empty
- `requirements.disabled_reason`: none
- `payouts_enabled`: true

A Custom individual account was created with the magic date of birth and `address_full_match`, and no `id_number`. Right after creation, `currently_due` was empty, `payouts_enabled` was false, and `pending_verification` listed the ID document, an extra document and the liveness check. Five minutes later:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: empty
- `requirements.disabled_reason`: none
- `payouts_enabled`: true

Stripe did not put `individual.id_number` in `currently_due`. The SIN field on 13d still appears when that field is due.

A test ID image uploaded through `POST /v1/payouts/documents` for front and back came back `201`. Stripe stored both sides on that person's `verification.document`.

The host person is now the representative (`relationship.representative` true) and `business_profile.support_phone` is their phone. A new business test account with those fields, the 13a details and the Canadian test bank came back with:

- `requirements.currently_due`: empty
- `requirements.eventually_due`: empty
- `requirements.past_due`: empty
- `requirements.pending_verification`: the company document, proof of registration, and the representative’s ID, extra document and liveness check
- `requirements.disabled_reason`: `requirements.pending_verification`
- `payouts_enabled`: false

The earlier business account, before the representative flag, had `relationship.representative` false. Stripe created one person with that relationship. `payouts_enabled` was false. `requirements.currently_due`:

- `business_profile.support_phone`
- `representative.address.city`
- `representative.address.line1`
- `representative.address.postal_code`
- `representative.address.state`
- `representative.dob.day`
- `representative.dob.month`
- `representative.dob.year`
- `representative.email`
- `representative.first_name`
- `representative.last_name`
- `representative.phone`
- `representative.relationship.title`

## Prompt 4-8 — final Section 4 QA (3 Dec 2026)

### A-fixes (commit before this pass)
Host-picked type (Car / SUV / Truck / Van / RV / Moped) on guest/host cards; VIN body style only on Manage → Ride details (`4dr Suv`). 2a extras host notes. Singulars: `1 trip`, `1 trip as a guest`, `1 day`.

### Listing end-to-end (fresh host `s4fresh+…`)
- Maestro VIN `TextField` entry failed repeatedly (field stayed empty / invalid); scene art’s Escape card matched “Found” falsely.
- Draft created via host API with VIN `1FMCU9GD0HUA33000` (2017 Ford Escape), SUV, 6 guided photos + 2 extras + muted 2s video, describe, smart price $75, extras (fuel/km/cleaning/delivery), 24h hours, notice later set to Right away (0), 2h turnover, instant book.
- Stripe Custom Individual via `POST /v1/payouts/connect/setup` with Canadian test bank `11000` / `000` / `000123456789` → `bankLast4` 6789. Later Stripe raised `individual.verification.proof_of_liveness` (past due; payouts paused). Liveness was **not** finished (per walk-host rule).
- Published on bedev; Manage showed Listed · Instant book, 9 photos · 1 video, Ride details `4dr Suv · 2017`.
- **Bug fixed:** first-time list CTA routed to Get Paid before the wizard. `startListRideFlow` now always opens `ListRideStack`; Your rides / Listings no longer redirect to Get Paid when the hub is empty.

### Manage
- Snooze Tomorrow then Listed again (UI). Price/notice/extras patched via API. Calendar block Dec 15–16 via `PUT …/blocked-days` after fixing availability shape.
- **Bug fixed + deployed:** storing hours object in `availability` made `blockedYmdsFromAvailability` throw `(availability ?? []) is not iterable` (public detail 500 + block days 500). Guard now requires `Array.isArray`; listing `availability` restored to blocked-day ranges; hours live in `hours` / `noticeMinutes` / `turnoverMinutes`.

### Guest bookings (walk guest + Stripe test PM)
- **Bug fixed + deployed:** `body.extras` as `{}` made `extras.some` throw on create. Now `Array.isArray` only.
- Trip1 Dec 5 10:00 → Dec 6 10:00 confirmed. Pickup Dec 6 11:00 → **409** buffer. Pickup Dec 6 12:00 → confirmed (2h turnover). Right away (~15 min) with `noticeMinutes: 0` → confirmed.
- Switch to approve-requests: two `pending_host` requests → decline with reason → accept. Host reviewed guest after a completed right-away trip.
- **Failed:** extension create returned **500** after a successful quote on an `active` trip (approve then 400 “No pending extension”). Not fixed in this pass.
- Section 3 QA ride (`c9f4286c-…`) still accepts a booking (returned `pending_host`); that test booking was cancelled. Listing left as-is.

### Payouts
- Individual path done for the fresh host (API). Hub banner: “Finish payout setup · A quick identity check.”
- Business 13a/13b/13c + “I’ll do this later” **not** walked on the phone this pass (fresh host already had Individual). Code path for later remains `I'll do this later` on `HostPayoutDetailsScreen`.
- Walk/Section host (`qa-host+s3@…`) has liveness due + `updateUrl` for 13d Continue with Stripe. Opening 13d on the sim after Manage was blocked (Profile tab not reachable from that stack in Maestro); liveness was not completed.

### Screens / scenes / a11y
- Full light/dark, large text, and Reduce Motion (dev `reduceMotion`) sweep vs every `04-hosting/reference-png` **not** completed in this pass. Screenshots under `qa/final/` cover boot, fresh login, earn CTA, VIN, Your rides, Manage, snooze.
- Scene timings (code): Earn 6s loop; VIN 5s loop; Request accepted 3.6s once; Declined 2.4s once; Listing live 3.2s once (+1.4s blink); Smart price 3.6s once; Payouts-ready coins ~4.8s loop; Request-calendar day trip ~5s loop. Reduce Motion → final frame, no loops.

### Cleanup
- Cancelled open Escape test bookings; unpublished the Escape listing. Completed/declined rows left for history. Section 3 QA ride unchanged.
- Old listing screens **kept** in the navigator (Prompt 4-8 did not fully pass UI PNG parity / extension / business-on-phone).

### Remaining differences / failures
1. Maestro cannot reliably type into hosting `TextField` (VIN).
2. Extension request 500 on active trip.
3. Business payouts + later → Preview/banner not exercised on device.
4. 13d Continue with Stripe not screenshot-confirmed on walk host this pass.
5. Incomplete PNG compare and a11y matrix.
6. Cover photo for Escape was a generic camo SUV stand-in (Mercedes badge visible) — replace with real Escape photos before any external share.

## Prompt 4-8 — sign-off close (3 Dec 2026)

### Product fixes shipped
- **Smart price (comparables):** API bars include `Rental counter (est.)` = median × 1.15; chip copy `% below the rental counter estimate` on 9a/9b. Agency-provider chart unchanged; host-only still hidden. Deployed to bedev with prior smart-price work.
- **VIN body style:** `formatVinBodyStyle` expands `4dr Suv` → `4-door SUV` (title-case; keep SUV/AWD/4WD). Manage → Ride details uses it.
- **Payout deep link:** `/payouts` defaults to `GetPaidLandingScreen` (routes from live Stripe status). Your rides unfinished banner: **Finish payout setup**.

### Payout walks (light + dark in `qa/final/`, uncommitted)
- **(a) Business:** 13a Business + Your role; 13b test bank `11000` / `000` / `000123456789`; 13c Ready for company host (`bankLast4` 6789, `currentlyDue` empty, payouts enabled).
- **(b) Later:** “I’ll do this later” → Preview; Your rides shows **Finish payout setup**.
- **(c) Identity:** Fresh host 13d “A quick identity check” → Continue with Stripe (Safari Connect) → back on 13d.

### Navigator cleanup
- Removed old listing screens from `ListRideStack` (files kept in git). Retargeted live pushes: Manage, HostVin, HostHours, ListingLive. Grep: no Profile/Trips/deep-link pushes to the old names. `CAR_FEATURES` lives in `constants/carFeatures.js`.
- API tests: **160/160** pass. Smoke: Your rides, list step 1 (VIN), Manage, payouts routing.
- Bedev: applied `listing-vin-live-unique.sql` (partial unique on live VINs). Inactive unpublished Escape VIN → status `exists: false`; live Malibu VIN → `exists: true`.

### Cleanup (this close)
- Cancelled remaining open Escape bookings (`pending_host`, `extended`). Unpublished Escape, Biz Escape, Later Escape. **Section 3 QA Ride** left listed.

### Still open
1. Maestro hosting `TextField` typing (VIN paste/type flaky).
2. Full PNG / large-text / Reduce Motion matrix vs every reference not re-run this close.
3. `GetPaidLandingScreen` route name still aliases the new start screen (old `GetPaidLandingScreen.js` / Step1–3 files remain unused).

Extension create 500 on an active trip was fixed in `a4f02e5` (guard + tests) and walked in the app.
