# W3 Trips: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Web commits: `7323324` (trips), `69d11fb` (agreement layout), `96951c2` (host trip page once the car is back), `0072aaf` (ride chips on phones). API commits: `04da1b0`, `46ee835`, `0de4d88` (spec only).

Screenshots: `build-png/`, taken on fedev against bedev with `qa-guest@` and `qa-host+s3@` (Dana). Desktop at 1440, phone at 390, light and dark where listed below.

## What was built

- **Trips list** (`/profile/trips?role=guest|host&tab=upcoming|past`). Guest/Host switch (only for people who host), Upcoming/Past tabs with counts.
  - Guest Upcoming: Happening now (big card with the trip progress bar), Waiting on (requests and saved `awaiting_verification` requests), Coming up.
  - Host Upcoming, in this order: **Ready to inspect**, Pickup passed, Return overdue, Needs your reply, Today, On the road, This week, Later. Ride filter chips when the host has more than one ride (one row that scrolls sideways on phones).
  - Past: stats row, Leave a review prompts, then the list.
  - The old `/profile/trips/requests`, `/active`, `/history` and `/agreements` redirect to the right role and tab. `/profile/trips/payouts` is unchanged (`trips.css` is kept for it).
- **Trip page** (`/profile/trips/:id`). It picks the state from the booking and the signed-in person, like the app:
  - Guest: request pending, upcoming (with check-in when it opens), active (live header, ending-soon banner, quick actions, return QR on desktop), returned, past (receipt, review, get help, book again), closed (cancelled, late cancel, host cancelled, declined, expired, no-show).
  - Host: request (accept / decline), upcoming, check-in, on the road, extension requested, return overdue, **returned · inspect**, past, cancelled.
- **Sub-pages and dialogs** (`/profile/trips/:id/:action`): `check-in`, `check-out`, `agreement`, `photos`, `receipt`, `extend`, `extension`, `cancel`, `review`, `report`, `charges`, `inspection`, `accepted`, `decline`. On phones every dialog is a bottom sheet.
- **Check-in and return photos.** Camera with stencils (`getUserMedia`). If the camera is denied or missing, it falls back to the file picker. Photos are resized before upload, and the queue lives in IndexedDB so a reload picks up where it stopped. Guest check-in: 10 shots (8 angles + licence front and back), then fuel, odometer, damage note, sign, Trip started. Return: 8 shots, then hold to end (with a Confirm button as the keyboard alternative). On desktop both start with a QR that opens the same step on a phone.
- **Agreement** (`/agreement`). Header with Signed / Not signed yet, the short version, the people, the ride and the trip, condition at check-in, acknowledgment and terms, agreement record. A Signatures card on the right with both names, and Print or save as PDF (the print layout drops the side column).
- **Extend** (guest) with the hold and bank verification (see Backend changes). **Extension** (host) shows both return times, what the host earns, and whether the new dates clash with another booking.
- **Cancel** with the refund preview, **Review** (guest and host), **Report an issue**, **After-trip charges** (guest view and Get help), **Return inspection** (host).
- **Scenes**: the app's trip scenes as React components with the same timings. With Reduce Motion they show the final frame.
- **Analytics** (GA4, no personal data): `check_in_started`, `check_in_photos_done`, `agreement_signed`, `trip_started`, `return_started`, `trip_ended`, `extension_requested`, `review_submitted`, `trip_cancelled`, `after_trip_help`, `request_accepted`, `request_declined`, `after_trip_charges_sent`, `issue_reported`, `guest_reviewed`.
- **Header bell** is hidden until W6. It had no inbox to open ("No dead controls").

### Decisions made while building

- **Returned, waiting for the host.** When the guest has ended the trip, the booking stays `checkout_pending` until the host acts. The web treats it as returned if `guestCheckedOutAt` or `hostCheckoutTripEndedAt` is set (`guestReturned` in `utils/tripsList.ts`).
  - Guest list card: "Returned · [Host] is checking the ride", with Trip details only.
  - Guest trip page: the past layout, with the chip "Returned · host is checking".
  - **Differs from the app.** The app shows "Finish checkout" for every `checkout_pending` trip, even after the guest has finished (`components/trips/ActiveTrip.js`). The web shows "Finish checkout" (linking to `/check-out`) only when no checkout time is recorded. Worth bringing the app in line.
- **Host "Ready to inspect".** `checkout_pending` trips get their own bucket at the top of the host list, with the yellow "Returned · inspect" chip. The host trip page shows "[Guest] returned your [ride]" with Inspect the return. The inspect button is no longer in the bottom action bar. "Need to end this trip early?" is hidden once the car is back.
- **After-trip window.** The 24 hours start at `hostCheckoutTripEndedAt`, or `guestCheckedOutAt`, or the booked end, in that order (the same as the server). After that the inspection shows "The 24-hour window has closed. Nothing was charged." and the Something damaged? card. The line under the totals says "Nothing is charged if you don't send within 24 hours." The late-return sentence uses the server's `lateMinutes`.
- **Extension clash.** The server's `conflict` flag wins. If the server says there's a clash and the local calendar check doesn't see one, the dialog still blocks Approve. The clash label uses the other trip's real dates ("Nov 27–30", "Nov 27 – Dec 7" across months). The copy says "approve", not "accept".
- **Extend dialog.** If a request is already pending, or there's no room after the trip, the button is "Back to my trip" instead of a disabled Request.
- **Review prompt** only on `completed` trips, like the app (the server doesn't check status).
- **Bad trip links.** A 400 from `GET /bookings/:id` (for example a short or mistyped ID) shows the "Trip not found" page, like 403 and 404, instead of "Something went wrong".
- **Past and closed pages** put the receipt and the help/book-again buttons in the right column on desktop.
- **Host review**: the web sends `tags` and `privateNote`. The app's host review doesn't send them yet; the API accepts both.
- **Report an issue** sends `{ issues: string[], note, photoUris }`.
- **App download links** point to the App Store only (no Google Play listing).

### Notification links

`utils/tripLinks.ts` maps every booking notification type to a web page, mirroring the app's `utils/bookingPushRoute.js`:

| Type | Opens |
|---|---|
| `extension` (host) | `/profile/trips/:id/extension` |
| `extension_approved`, `extension_declined` | `/profile/trips/:id/extension?outcome=…` |
| `after_trip_charges` | `/profile/trips/:id/charges` |
| `inspection_ready` | `/profile/trips/:id/inspection` |
| `request_expired` | `/profile/trips?role=host&tab=upcoming` |
| `payout_*` | `/profile/trips/payouts` |
| `credit_earned` | `/profile/referrals-credits` |
| everything else with a booking | `/profile/trips/:id` |

Nothing uses the map yet: the web has no inbox until W6. **API emails and SMS have no trip links today.** The only web links in API emails are `/`, `/list-your-ride`, `/reset-password`, `/verify-email` and `/confirm-email-change`, and all five pages exist on the new site.

## Backend changes

Both are deployed to **bedev** only. **Production only at cutover.**

1. **Bank verification (3DS) for extension holds** (`04da1b0`, `payments.service.ts`, `bookings.service.ts`, `bookings.controller.ts`). It works the same way as the W2 booking hold. Only when the request body has `supportsAuthentication: true` (sent by the web only), the hold is created card-only with `use_stripe_sdk: true`. If the bank asks, the API replies `402 { code: 'PAYMENT_AUTHENTICATION_REQUIRED', clientSecret, paymentIntentId }`. The web completes the step with Stripe, then retries `POST /bookings/:id/extension` with the **same Idempotency-Key** and `stripePaymentIntentId`. **Without the flag, behaviour is exactly as today**, so existing app builds are unaffected. Spec: `extension-hold-authentication.spec.ts`. **The app should adopt the same flag later**; today a card that needs verification still fails there. Test card on fedev: 4000 0025 0000 3155.
2. **After-trip preview and quote** (`46ee835`, `after-trip-charges.ts`, `bookings.service.ts`, `bookings.controller.ts`). Additive only.
   - `GET /bookings/:id/after-trip-charges/preview` keeps every existing field and totals. It now also lists every charge the host can turn on, each with `defaultOn` (the defaults are first; totals still cover only the defaults).
   - New `POST /bookings/:id/after-trip-charges/quote { items }` returns the totals for the host's current selection (`hostCents`, `guestCents`, `items`, `windowOpen`, `lateMinutes`) plus `missing` (photo, note or receipt amount still needed) instead of throwing. The web shows only these server numbers and never computes the final amounts.
   - Spec: `after-trip-quote.spec.ts`.

`0de4d88` only fixes a test: `host-earnings.spec.ts` compared against `apps/web/src/utils/hostEarnings.ts`, which W3 replaced with `hostBookingEarnings.ts`. **API tests: 301/301 pass.** `extension-flow.spec.ts` is not in the test script and fails on `main` too (it creates a trip that ends less than an hour from now). It was left as it is.

## Bedev data changes (dev only, nothing on production)

One call, as `qa-host+s3@rentyourride.ca`, using the bedev-only QA clock:

```
POST /v1/dev/qa/bookings/b1e98784-83ba-4610-b810-ac7ab433935a/clock
{"start":1796310000000,"end":1796482800000,"startTime":"10:00 AM","endTime":"10:00 AM","returnedAt":1796606876101}
```

It keeps the booked dates (Dec 3 to 5) and sets `lifecycle.guestReturnReadings.at` and `hostCheckoutTripEndedAt` to Dec 6, 8:27 PM. That opened a fresh 24-hour charge window for the returned-trip screens. The booking is still `checkout_pending`. **No charges were sent** and no bookings were created, accepted, declined, extended or cancelled.

## Tested

| Case | Result |
|---|---|
| `npm run web:typecheck`, web build (testing) | Pass |
| Web unit tests | 34/34 (new `utils/tripsList.spec.ts`: returned-trip check, the Ready to inspect bucket, clash label across months) |
| API tests | 301/301 |
| Every guest state on fedev with the QA trips: active, upcoming, returned, past, cancelled, late cancel, host cancelled, declined, no-show | Right layout, chip and buttons |
| Every host bucket on fedev | Right section and chip; returned trip in Ready to inspect |
| Inspection with the window open (booking `b1e98784`) | Rows from the preview, totals from the quote, 21 h left line |
| Inspection after the window | Closed note, nothing to send |
| Extension where the server reports a clash (booking `680f7342`) | Approve blocked, "overlaps Quinn's Nov 27 – Dec 7 trip" |
| Extend with a request already pending | "Back to my trip" |
| Agreement for a trip signed in the app | Both signatures, print layout one column |
| Short or wrong trip ID | Trip not found |
| Light and dark, desktop and phone | See screenshots |

### Not tested yet

These "Done when" items still need a run on fedev against bedev. Most of them create real test-mode bookings or charges:
- Accept a request on the web, and decline another with a reason.
- Guest check-in on a **real iPhone (Safari) and Android phone (Chrome)**: 10 photos, fuel, odometer, damage note, sign, Trip started. A reload in the middle, and the camera-denied fallback.
- Scanning the desktop QR with a phone (opens the same step, after log in if needed).
- Host check-in with 8 photos.
- Extend: one approved on the web (captured) and one declined (released), and the bank-verification card 4000 0025 0000 3155.
- Guest return with hold to end, then host inspection: send charges, and the No charges path; the guest then sees the charges and Get help.
- Both reviews, cancel with the preview, report an issue.
- Keyboard and VoiceOver pass (tabs and radios, dialog focus, hold-to-end alternative, photo labels).

## Board comparison

Captures (`build-png/`):
- Guest list: `trips-guest-upcoming` (1440 light/dark, 390 light), `trips-guest-past` (1440 light/dark).
- Guest trip: `trip-active` (1440 and 390, light/dark), `trip-upcoming` (1440 light/dark), `trip-past` and `trip-closed-late` (1440 light).
- Flows: `checkin-handoff` (1440 light/dark, the desktop QR step), `checkin-start` (390 light/dark), `return-start` (390 dark), `agreement` (1440 light/dark), `dialog-extend` and `dialog-receipt` (1440 light).
- Host: `trips-host-upcoming` (1440 light/dark, 390 light), `host-trip-returned` (1440 light/dark), `host-inspection` (1440 light/dark, 390 light), `host-extension` (1440 light).

Remaining differences:
- **Inspection readings** show "—" for odometer and fuel on QA trips that were moved with the clock tool, because they have no real readings. Real returns fill them in.
- **Phone tab bar and Crisp**: on pages with the bottom tab bar (trips list, home, search), the Crisp bubble sits over the Profile tab. This comes from W1/W2 (the W2.1 fix hides Crisp only on listing, find and checkout). Decide whether to hide the bubble on phone pages with the tab bar or lift it above the bar.
- The cancel dialog links to `/terms-conditions?section=cancelation` for the full policy (there is no separate policy page yet).

## Ship at cutover

1. Deploy the API (`04da1b0`, `46ee835`; `0de4d88` is test-only) to production **before** the web. If the web goes first, the inspection can't load its quote, and extension cards that need bank verification fail as they do today.
2. Deploy the web build from `web-redesign`.
3. **Universal links: the QR and trip links will not open the app yet.** Neither `apple-app-site-association` nor `assetlinks.json` is served from rentyourride.ca, so a scanned QR or a trip link always opens the website (which works on its own). To open the app when it's installed:
   - Serve `/.well-known/apple-app-site-association` (team ID + `com.rentyourride.ios`, paths `/profile/trips/*`). `assetlinks.json` only matters if an Android app ships.
   - Add the `applinks:` associated domain to the iOS app.
   - Map `/profile/trips/:id/...` in the app's deep-link handler.
4. After the API deploy, make one real extension with a card that asks for bank verification, then decline it. Stripe test cards don't work against the live API, so this can't be checked earlier.
5. The app should send `supportsAuthentication: true` for extensions in a later release (backend change 1).
