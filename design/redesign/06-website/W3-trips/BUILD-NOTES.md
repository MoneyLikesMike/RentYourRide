# W3 Trips: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Web commits: `7323324` (trips), `69d11fb` (agreement layout), `96951c2` (host trip page once the car is back), `0072aaf` (ride chips on phones), `402f6b3` (Crisp above the phone tab bar), `40a0797` (camera fix, request-sent copy), `1fb05af` and `8f430a8` (extend dialog), `125cbb5` (Crisp chat over dialogs, celebration chips), `6b6369e` (review stars keyboard), `aafac53` (QR copy). API commits: `04da1b0`, `46ee835`, `0de4d88` (spec only), `5593c7d`, `9e8e98b`, `9fb3e81`.

Screenshots: `build-png/`, taken on fedev against bedev with `qa-guest@` and `qa-host+s3@` (Dana). Desktop at 1440, phone at 390, light and dark where listed below. `build-png/e2e/` has captures from the end-to-end runs (headless Chrome, 1024 wide on desktop, 390 on phones).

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
- **Extend dialog.** If a request is already pending, or there's no room after the trip, the button is "Back to my trip" instead of a disabled Request. The server's `limitLabel` shows under the stepper, like the app. "New return" shows the new date (it used to repeat the current return date).
- **Camera after the fuel and odometer prompts.** The video element unmounts while the still is shown, so the stream is attached again on every mount (a callback ref in `PhotoFlowPage.tsx`). Before the fix the camera came back black after the fuel prompt.
- **Help from a dialog.** "Something's not right? Get help" sits inside the charges dialog. Crisp was hidden under any open dialog, so the chat opened invisibly. The open chat now shows over dialogs; only the closed launcher hides (`ryr-crisp-open` in `CrispChat.tsx` and `crisp.css`). A help button pressed before Crisp loads is no longer closed again by the "launcher only" rule.
- **Crisp on phone pages with the tab bar** sits 12px above the bar instead of over the Profile tab.
- **Review stars** are one Tab stop. The arrow keys, Home and End change the rating.
- **Request sent** (after booking) says check-in happens "On your phone, with photos and the agreement."
- **QR handoff** says "It opens this step in your phone's browser." It used to say "or in the app if you have it", which isn't true until universal links ship (see Ship at cutover).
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

All six are deployed to **bedev**. **3, 4, 5 and 6 went to production on Dec 7 as a hotfix** (see Production API hotfix); 1 and 2 ship at cutover.

1. **Bank verification (3DS) for extension holds** (`04da1b0`, `payments.service.ts`, `bookings.service.ts`, `bookings.controller.ts`). It works the same way as the W2 booking hold. Only when the request body has `supportsAuthentication: true` (sent by the web only), the hold is created card-only with `use_stripe_sdk: true`. If the bank asks, the API replies `402 { code: 'PAYMENT_AUTHENTICATION_REQUIRED', clientSecret, paymentIntentId }`. The web completes the step with Stripe, then retries `POST /bookings/:id/extension` with the **same Idempotency-Key** and `stripePaymentIntentId`. **Without the flag, behaviour is exactly as today**, so existing app builds are unaffected. Spec: `extension-hold-authentication.spec.ts`. **The app should adopt the same flag later**; today a card that needs verification still fails there. Test card on fedev: 4000 0025 0000 3155.
2. **After-trip preview and quote** (`46ee835`, `after-trip-charges.ts`, `bookings.service.ts`, `bookings.controller.ts`). Additive only.
   - `GET /bookings/:id/after-trip-charges/preview` keeps every existing field and totals. It now also lists every charge the host can turn on, each with `defaultOn` (the defaults are first; totals still cover only the defaults).
   - New `POST /bookings/:id/after-trip-charges/quote { items }` returns the totals for the host's current selection (`hostCents`, `guestCents`, `items`, `windowOpen`, `lateMinutes`) plus `missing` (photo, note or receipt amount still needed) instead of throwing. The web shows only these server numbers and never computes the final amounts.
   - Spec: `after-trip-quote.spec.ts`.
3. **Extension cap ignored earlier trips** (`5593c7d`, `listing-availability.ts`). Found in the e2e run. For rides on the new availability settings, `latestExtensionEndMs` capped the return at the start of *every* other open booking on the ride, including trips that began before this one. Any ride with an earlier booking still `confirmed` or `active` (overdue, or never closed) therefore offered **0 extra days on every later trip** ("That return would run into the next trip"). The older `extensionLimit` only counts bookings after the current return day; the new one now skips trips that start before the current return. This is a bug on `main` and production today, for the app as well. Spec: "an earlier trip that is still open does not cap the extension".
4. **Extension hold key replayed a cancelled hold** (`9e8e98b`, `bookings.service.ts`, `extension-quote.ts`). Found in the e2e run. The Stripe idempotency key was `bookingId + newEndMs + card`. After a host declined (the hold is cancelled), a new request for the same return got Stripe's saved reply for the first hold. On the web that showed a bank check on a cancelled payment and stopped. In the app (off-session) it would have saved the **cancelled** hold as the new one, so approving would fail to capture. The key now includes how many extension requests the booking already has (`extensionHoldIdempotencyKey`), so a retry of one request keeps its key and a new request gets a new hold. Also a bug on `main` and production today. Spec: `charge-card-fallback.spec.ts`.
5. **Extension limit wording** (`9fb3e81`, `listing-availability.ts`). On the new availability settings, every capped quote said "That return would run into the next trip", even with 11 free days. Both the app and the web show this label under the stepper, so guests were told they couldn't extend when they could. It now says "Available until Wed, Jun 24" (the last return day the stepper allows), like the older "Available until … · next booking" label. "That return would run into the next trip" stays for 0 days. Spec: "names the last free return day when the next trip caps an extension".
6. **Host check-in locked by a host signature** (`e5adf50`, `agreement-record.ts`, `bookings.service.ts`). The host's check-in photos and readings locked as soon as `hostAgreementSignedAt` was set. Older app builds (before the Dec 1 trips rebuild) let the host sign and start the trip without photos, so on those trips the host could never add check-in photos. They now lock only once the host's check-in readings are saved or the trip has ended (`guestCheckedOutAt`, `hostCheckoutTripEndedAt`, or status `checkout_pending`, `completed`, `cancelled`, `declined`, `no_show`). The guest's lock on the guest signature is unchanged. Spec: `agreement-record.spec.ts`.

`0de4d88` only fixes a test: `host-earnings.spec.ts` compared against `apps/web/src/utils/hostEarnings.ts`, which W3 replaced with `hostBookingEarnings.ts`. **API tests: 306/306 pass** (304 before change 6). `extension-flow.spec.ts` is not in the test script and fails on `main` too (it creates a trip that ends less than an hour from now). It was left as it is.

## Bedev data changes (dev only, nothing on production)

Accounts: `qa-guest@rentyourride.ca` (Quinn) and `qa-host+s3@rentyourride.ca` (Dana). Ride: Section 3 QA Ride `c9f4286c-cc81-419a-a2bf-dad43a008f7d`. Stripe is in **test mode** on bedev; every amount below is a test charge.

**Before the e2e run.** One QA clock call:

```
POST /v1/dev/qa/bookings/b1e98784-83ba-4610-b810-ac7ab433935a/clock
{"start":1796310000000,"end":1796482800000,"startTime":"10:00 AM","endTime":"10:00 AM","returnedAt":1796606876101}
```

It keeps the booked dates (Dec 3 to 5) and sets `lifecycle.guestReturnReadings.at` and `hostCheckoutTripEndedAt` to Dec 6, 8:27 PM. That opened a fresh 24-hour charge window for the returned-trip screens. The booking is still `checkout_pending`, with no charges sent.

**E2E run (Dec 6–7).** Four bookings created on the web by Quinn, plus what happened to each:

- **R1 `72a8e980-50dd-4bc5-a775-dad14e1d6a39`**, booked for Jan 11–13 2027, 10 AM, card 4242, $127.60. Now `completed`.
  - Dana accepted it on the trip page. Payment captured.
  - Three QA clock calls (`POST /v1/dev/qa/bookings/72a8e980…/clock`):
    - `{"start":1796617800000,"end":1796832000000,"startTime":"10:30 PM","endTime":"10:00 AM"}`
    - `{"start":1796580000000,"end":1796832000000,"startTime":"10:30 PM","endTime":"10:00 AM"}` (pickup Dec 6, 10:30 PM; return Dec 9, 10 AM)
    - `{"start":1799690400000,"end":1799863200000,"startTime":"10:00 AM","endTime":"10:00 AM"}` (back to Jan 11–13, while active)
  - Host check-in: 8 photos, fuel ¾, 48,210 km. Guest check-in: 10 photos, fuel ½, 48,230 km, damage note "Small scratch on the rear bumper", signed "Quinn Guest", trip started.
  - Extension +1 day, declined by Dana. The $63.80 hold was cancelled. A second +1 day request was approved, $63.80 captured on 4242, and the return moved to Jan 14.
  - Guest return: 8 photos, fuel ¼, 48,420 km, then `checkout_pending`.
  - Dana sent after-trip charges: Fuel $30 and Cleaning $160, with a return photo. Quinn was charged $209.00 on 4242.
  - Quinn pressed Get help on the charges during the runs, which set `helpRequestedAt`. The Crisp chat opened, but no message was sent.
  - Reviews: Quinn gave 4★ with "Great communication" and "Smooth pickup and a clean ride." Dana gave 4★ with "Respectful" and "Returned on time and tidy. Easy to host."
- **R2 `8444fa21-…`**, Jan 18–20 2027, card 4242. Dana declined it on the web with the reason "QA: testing the decline flow on the website". The hold was released.
- **R3 `553bcf45-5db6-402e-a371-cf205abd6fe6`**, Jan 25–27 2027, card 4242. Dana accepted it from the trips list. Quinn later cancelled it on the web ("Plans changed"), with a full refund of $127.60 to 4242. Now `cancelled`.
- **R4 `7ba24bc1-faed-4f9b-a316-e7efcffb1998`**, booked for Feb 1–3 2027 with the bank-verification card. Now `completed`.
  - Quinn added card 4000 0025 0000 3155 in checkout (bank check passed), so that card is now saved on `qa-guest`. The booking needed a second bank check.
  - Setup for the extension test, through the API rather than the pages, because the check-in flow had already been tested on R1:
    - Dana accepted.
    - QA clock: `{"start":1796580000000,"end":1796752800000,"startTime":"8:00 PM","endTime":"8:00 PM","checkInDone":true,"pickedUpAt":1796617724858}`.
    - Quinn called `checkin/start`, `agreement/sign` ("Quinn Guest") and `trip/start`. There are no guest check-in photos.
  - Extension +1 day with a bank check, declined by Dana because it clashed with booking `f889359d`. The hold was cancelled.
  - QA clock to Jan 18–20: `{"start":1800295200000,"end":1800468000000,"startTime":"10:00 AM","endTime":"10:00 AM"}`.
  - Extension +1 day with a bank check, approved, $63.80 captured on 3155. Return moved to Jan 21.
  - Guest return: 8 photos, fuel ¼, 48,420 km. Dana closed it with **no charges**.
  - Dana reported an issue: "New damage", 1 photo, "Small chip on the windshield, not in the check-in photos."

Left over:
- One uncaptured test PaymentIntent, `pi_3UjtT5BeaPQAEbXm0XruTgmo`, from the first R4 checkout, where the bank check wasn't completed. Stripe expires it.
- A few photo uploads from aborted check-in runs that aren't attached to any booking.

## Tested

| Case | Result |
|---|---|
| `npm run web:typecheck`, web build (testing) | Pass |
| Web unit tests | 34/34 (new `utils/tripsList.spec.ts`: returned-trip check, the Ready to inspect bucket, clash label across months) |
| API tests | 304/304 |
| Every guest state on fedev with the QA trips: active, upcoming, returned, past, cancelled, late cancel, host cancelled, declined, no-show | Right layout, chip and buttons |
| Every host bucket on fedev | Right section and chip; returned trip in Ready to inspect |
| Inspection with the window open (booking `b1e98784`) | Rows from the preview, totals from the quote, 21 h left line |
| Inspection after the window | Closed note, nothing to send |
| Extension where the server reports a clash (booking `680f7342`) | Approve blocked, "overlaps Quinn's Nov 27 – Dec 7 trip" |
| Extend with a request already pending | "Back to my trip" |
| Agreement for a trip signed in the app | Both signatures, print layout one column |
| Short or wrong trip ID | Trip not found |
| Light and dark, desktop and phone | See screenshots |

### End-to-end on fedev against bedev

Run in headless Chrome (puppeteer) on fedev, with a fake camera on phone widths (390). Bookings and charges are listed under Bedev data changes. Captures in `build-png/e2e/`.

| Case | Result |
|---|---|
| Host accepts a request on the trip page (R1) and from the list (R3); declines one with a reason (R2) | Pass. Accepted trips are confirmed and paid; the declined hold is released |
| Desktop QR on the host's check-in step | Decodes to the same step's fedev URL. Signed out, the phone gets the sign-in page; after sign-in it lands on the same step |
| Host check-in on a phone, 8 photos, fuel and odometer | Pass. **Bug found and fixed:** the camera was black after the fuel prompt (`40a0797`) |
| Guest check-in: 4 photos, reload, then the rest | Resumes where it stopped (IndexedDB). 10 photos, fuel, odometer, damage note, sign, "You're on your way!". The API has all 10 photos, the readings and the signature |
| Camera denied | Upload fallback shows; a picked photo counts as the step |
| Extend, host declines | Hold placed, then cancelled; booking `extension_declined`, return unchanged |
| Extend, host approves | New hold, captured on approve; booking `extended`, return +1 day. **Bugs found and fixed:** the extension cap and the hold key (Backend changes 3 and 4), plus the "New return" date in the dialog |
| Bank-verification card 4000 0025 0000 3155 | Added in checkout (bank check), booking (bank check), extension: 402, Stripe's test challenge, Complete, request sent, host approves, captured |
| Host sees an extension that clashes with another trip | Approve blocked with the other trip's dates |
| Guest return on a phone: 8 photos, then hold to end | A 0.5 s hold does nothing; holding Space ends the trip. "Trip complete!" with km driven; booking stays `checkout_pending` |
| Host inspection, send charges (Cleaning with a return photo, plus the default Fuel) | Totals from the quote ($190 to the host, $209 to the guest). Booking `completed`. Guest page lists each charge, the card and the photos |
| Host inspection, No charges | Booking `completed`, status `none`. Guest sees "No after-trip charges" |
| Guest Get help on the charges | Records `helpRequestedAt`. **Bug found and fixed:** the Crisp chat opened hidden behind the dialog (`125cbb5`) |
| Guest and host reviews | Both sent. Guest trip page shows "You rated 4" with the text |
| Guest cancels with the preview | $127.60 paid, $127.60 refund, "More than 24 hours before pickup — free". Booking `cancelled` |
| Host reports an issue with a photo | Sent, "Report submitted" |
| Keyboard: review dialog | Focus starts on Close and stays in the dialog while tabbing. The stars are one Tab stop (fixed in `6b6369e`) and the arrow keys change the rating. Escape closes and returns focus to "Leave a review" |
| Celebration chips | Were an unstyled list; now mint capsules as on the board (`125cbb5`), light and dark |

### Not tested yet

- Check-in and return on a **real iPhone (Safari) and Android phone (Chrome)**. The runs above used Chrome's fake camera, and the QR was decoded from a screenshot rather than scanned.
- VoiceOver pass (photo labels, hold-to-end's dialog alternative, live regions).

## Board comparison

Captures (`build-png/`):
- Guest list: `trips-guest-upcoming` (1440 light/dark, 390 light), `trips-guest-past` (1440 light/dark).
- Guest trip: `trip-active` (1440 and 390, light/dark), `trip-upcoming` (1440 light/dark), `trip-past` and `trip-closed-late` (1440 light).
- Flows: `checkin-handoff` (1440 light/dark, the desktop QR step), `checkin-start` (390 light/dark), `return-start` (390 dark), `agreement` (1440 light/dark), `dialog-extend` and `dialog-receipt` (1440 light).
- Host: `trips-host-upcoming` (1440 light/dark, 390 light), `host-trip-returned` (1440 light/dark), `host-inspection` (1440 light/dark, 390 light), `host-extension` (1440 light).

Remaining differences:
- **Inspection readings** show "—" for odometer and fuel on QA trips that were moved with the clock tool, because they have no real readings. Real returns fill them in.
- The cancel dialog links to `/terms-conditions?section=cancelation` for the full policy (there is no separate policy page yet).

## Production API hotfix (Dec 7)

Branch `api-hotfix-extensions`, from `main` (`35dbea0`), with no website changes: `98990bb` (= `5593c7d`), `01871d6` (= `9e8e98b`, without the `supportsAuthentication` line from `04da1b0`), `8061140` (= `9fb3e81`) and `cae13d2` (backend change 6, the same as `e5adf50`). API tests 286/286 on `main`. Deployed to bedev, re-tested, then deployed to production with `AWS_PROFILE=ryr-prod npm run api:deploy:prod`. Production health is OK, and the build has the lock fix and the new hold key but not `04da1b0`. Bedev then went back to `web-redesign`'s API (`e5adf50`).

**Why the host was locked out on RYR-4926** (booking `492621d9-7184-4249-a416-15b87353d048`, read-only lookup on production; the booking was not changed). It's an instant book created Dec 6 at 22:32:17 UTC. 53 seconds later the iOS app's old host check-in flow wrote, in order:
- empty `hostRentalAgreementDamageNotes` and `hostCheckInDamageNotes`;
- `hostCheckedInAt`, `hostRentalAgreementCompletedAt` and `hostRentalAgreementSignedAt` (22:33:10.711);
- then, through the app's lifecycle sync, `agreement/sign` as the host, which set `hostAgreementSignedAt` and `agreementSignerRole: "host"` (22:33:10.976);
- then `hostTripStartedAt` and trip start (22:33:14), which made it `active`.

It has no host photos or readings, and the guest has not checked in. The old website writes the same signature keys but never the damage-note keys, so it was the app, on a build from before the Dec 1 trips rebuild (`dfce646` removed that path).

**Bedev re-test (API only, as the production app calls it):**

| Case | Result |
|---|---|
| Extension: request +1 day, host declines, request the same return again, host approves | Pass. The approval captured the new hold; booking `extended`, return +1 day |
| Host check-in after the same writes as RYR-4926, booking still `confirmed` | Pass. Host's 8 photos and readings accepted, then a second save is refused as locked |
| The same, with check-in start and the host's trip start, booking `active` (exactly RYR-4926) | Pass, same as above |
| Guest check-in on both | Photos and readings accepted, locked after the guest signs |

The first approval returned 409 "overlaps another trip": QA booking `5d623aa3` (Dec 7 01:57 – Dec 9 01:57 UTC) overlapped the clocked test trip. Moving the return to 9:00 PM cleared it. That's test data, not a bug.

**Bedev data changes for the hotfix test.** Four bookings created on fedev by Quinn on the QA ride, card 4242:

- **`a6a885ff-75cc-45eb-9916-221eaff1d199`**, booked for Dec 20–22. Now `extended`.
  - Dana accepted it.
  - QA clock: `{"start":1796580000000,"end":1796752800000,"startTime":"8:00 PM","endTime":"8:00 PM","checkInDone":true,"pickedUpAt":1796658217461}`.
  - Quinn called `checkin/start`, `agreement/sign` ("Quinn Guest") and `trip/start`.
  - Extension +1 day ($63.80), declined. A second request for the same return was stopped at approval by the 409 above, then declined.
  - QA clock again with `"endTime":"9:00 PM"`.
  - Two more +1 day requests: one declined, one approved and $63.80 captured. Return moved to Dec 9, 9:00 PM; trip total $127.60 → $191.40.
- **`2ca5cac4-587d-4ef9-b81c-737de8c56d05`** (Dec 23–25), **`e5876757-43ff-4162-ba95-c5631a409e00`** (Dec 26–28) and **`cfe5d4f7-ffaa-4c50-9305-927b615e35f4`** (Dec 29–31). On each:
  - Dana accepted it.
  - QA clock: `{"start":1796580000000,"end":1796752800000,"startTime":"8:00 PM","endTime":"8:00 PM"}`.
  - Dana's lifecycle writes: empty damage notes, the legacy host signing keys ("Dana Host"), `agreement/sign` as the host, and `hostTripStartedAt`.
  - Host check-in: 8 photos, readings (2ca5cac4: ¾, 48,210 km; the other two: ½, 51,002 km).
  - Guest check-in: 2 photos, the same readings, signed "Quinn Guest".
  - `cfe5d4f7` also had `checkin/start` and the host's `trip/start`, so it's `active`. On `e5876757` the host's `trip/start` was refused ("Invalid transition"), so it and `2ca5cac4` are still `confirmed`.

## Ship at cutover

1. Deploy the API (`04da1b0`, `46ee835`; `0de4d88` is test-only) to production **before** the web. If the web goes first, the inspection can't load its quote, and extension cards that need bank verification fail as they do today. `5593c7d`, `9e8e98b`, `9fb3e81` and the lock fix are already on production (Dec 7 hotfix); merge `main` with `api-hotfix-extensions` so the branches don't drift.
2. Deploy the web build from `web-redesign`.
3. **Universal links: the QR and trip links will not open the app yet.** Neither `apple-app-site-association` nor `assetlinks.json` is served from rentyourride.ca, so a scanned QR or a trip link always opens the website (which works on its own). To open the app when it's installed:
   - Serve `/.well-known/apple-app-site-association` (team ID + `com.rentyourride.ios`, paths `/profile/trips/*`). `assetlinks.json` only matters if an Android app ships.
   - Add the `applinks:` associated domain to the iOS app.
   - Map `/profile/trips/:id/...` in the app's deep-link handler.
4. After the API deploy, make one real extension with a card that asks for bank verification, then decline it. Stripe test cards don't work against the live API, so this can't be checked earlier.
5. The app should send `supportsAuthentication: true` for extensions in a later release (backend change 1).
