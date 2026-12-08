# W3 · Trips (website)

Branch `web-redesign`, fedev only, same rules as W1 and W2.

**Product rules come from the app's SPECs:**
- `design/redesign/03-trips/SPEC.md`: all of it, including "Backend changes", "Answers to the 3-0 review" and "Extensions".
- `design/redesign/04-hosting/SPEC.md` sections 2–4: booking request, host extension request, host reviews the guest.

The website calls the same endpoints, with the same bodies, in the same order as the app. The API work for these sections is already on bedev (Section 3 and 4 sign-offs), so W3 should need no new endpoints. If you find one missing, list it under "Backend changes" in BUILD-NOTES and stop to ask. Where this file and the app SPEC disagree, ask; don't guess.

**Boards and sources:**
- Desktop (`reference-html/`):
  - Lists:
    - **WebTrips**: guest Upcoming list.
    - **WebTripsPast**: guest Past list.
    - **WebTripsHost**: host Upcoming list.
  - Guest trip pages:
    - **WebTripUpcoming**: confirmed trip.
    - **WebTripActive**: trip in progress.
    - **WebTripPast**: completed trip with receipt.
  - **WebTripActions**: extend, extension requested, review, review sent, after-trip charges (guest), cancel.
  - **WebTripChanges**: trip cancelled, host cancelled, extension approved / declined, trip ending soon, report submitted, check-in opens tomorrow.
  - **WebAgreement**: the full rental agreement and agreement record.
  - **WebCheckIn**: desktop QR handoff for check-in. The same idea is used for return.
  - Host:
    - **WebHostRequest**: booking request.
    - **WebHostTrip**: host booking details and earnings.
    - **WebHostReturn**: return inspection and after-trip charges.
    - **WebHostTripStates**: decline sheet, request accepted, report an issue, review the guest, trip closed.
- Phone browsers (`reference-html/`): **MobileCheckInStart**, **MobileCheckInPhoto**, **MobileCheckInSign**, **MobileTripStarted**, **MobileEndTrip**. They show the browser-specific parts: camera permission, "Upload photos instead", and the hold button on a computer.
- Everything else on phones (< 768) follows the app PNGs:
  - `design/redesign/03-trips/reference-png/` (01a–13);
  - `design/redesign/04-hosting/reference-png/` (02a–04b).
- **Host Past on desktop** has no board. Use the WebTripsPast layout with the app's 1d content: the "Earned in 2026" card and each trip's earnings.
- **Host extension request on desktop** has no board. Use the app's 3a in a centred card, like the other desktop state screens.

Use the W1 and W2 components: `ListingCard`, `Dialog`, `Drawer`, `Chip`, `TextField`, `StateScreen`, the result screens and `ReceiptLines` if W2 made one. Add the app's shared pieces as web components once: `Segmented`, `TripCard` (big and row), `ProgressBar4`, `ReceiptLines`, `ChargeSwitchRow`, `StatChips`, `Celebration`.

## 0. URLs (keep the old ones working)

| Page | URL |
|---|---|
| Trips list | `/profile/trips?role=guest\|host&tab=upcoming\|past` (remember the last role in `localStorage`) |
| Trip detail (guest or host, by the signed-in person's role on that booking) | `/profile/trips/:bookingId` |
| Check-in | `/profile/trips/:bookingId/check-in` |
| Return | `/profile/trips/:bookingId/check-out` |
| Full agreement | `/profile/trips/:bookingId/agreement` |
| Extend, cancel, review, after-trip charges, report, return inspection | sub-routes of the trip (e.g. `/profile/trips/:bookingId/extend`). On desktop they open as a dialog over the trip page, so the URL can be shared and Back closes them. |

- The old section pages `/profile/trips/requests`, `/active`, `/history` and `/agreements` redirect to the list, with the matching role and tab.
- Find every link the emails, SMS and push notifications send (search the API's notification and email code). List them in BUILD-NOTES, and make each one land on the right new page.
- Signed out on any trip URL → log in → back to the same URL.

## 1. Trips list (`/profile/trips`)

App section 1. Desktop boards: WebTrips, WebTripsPast, WebTripsHost.
- **Title and switches:** title "Trips", then the Guest / Host `Segmented`, then Upcoming / Past with counts. Hide Host for someone with no rides and no host bookings.
- **Guest Upcoming:**
  - **Happening now:** a big `TripCard` with `ProgressBar4` and the right buttons.
    - An active trip past its return time stays here, with "Return was due 2 h ago" in orange.
  - **Waiting on:**
    - `pending_host` with the reply countdown (orange under 1 hour).
    - `awaiting_verification`: "Request saved · licence check". **Live bug:** the old web hid these.
  - **Coming up:** soonest first. Today's pickup shows a big card.
- **Guest Past:**
  - Stats card.
  - "How was the [ride]?" review card for the newest completed trip with no guest review.
  - Trips grouped by month, with "You rated 5" or "Review due".
  - Cancelled and declined trips are faded, with what happened.
  - Older months and years fold into rows.
- **Host Upcoming:**
  - Ride filter chips (more than one ride).
  - **Needs your reply**, with the countdown and Accept / Decline on the row.
  - **Today**, **On the road**, **This week**, **Later**.
- **Host Past:** "Earned in 2026" with a Payouts link (to the current payouts page until W5), then months with totals and each trip's earnings (`hostReceiveCents` plus after-trip charges received).
- **Sorting** uses status, not a 24-hours-after-end rule. Past is `completed`, `cancelled` and `declined` only (app answers, item 13).
- **Empty state:** "No trips yet" with the road scene and Find a ride.
- **Data:** `GET /v1/bookings?role=guest|host`, filtered and grouped exactly as the app does (`utils/tripsList.js`).
- **Live bug:** agreements were listed from web-only signed fields, so trips signed in the app never showed. The agreement now opens from each trip's Documents, using the server's per-person agreement fields.

## 2. Guest trip page (`/profile/trips/:bookingId`)

One page that changes with the status, as in the app (2, 6, 10).
- **Upcoming** (`confirmed`, `checkin_pending`), board WebTripUpcoming:
  - Photo hero, Confirmed chip, "Your trip starts …".
  - Quick actions: Message, Directions, Agreement, Extend.
  - Pickup and return, what's included, host card, payment (card last 4, total, free cancellation date), "Before you go", Cancel trip.
  - **Check-in:**
    - On a computer: the **Check in on your phone** card with a QR code to this trip's check-in URL.
    - On a phone: **Start check-in**.
    - Before check-in opens: the "Check-in opens tomorrow" state (WebTripChanges). Same timing rule as the app.
- **Waiting statuses** (`pending_host`, `awaiting_verification`): the trip page shows the W2 "Request sent" or "Request saved" timeline, with Cancel request.
- **Declined or expired request:** the trip page shows the W2 "host declined" or "request expired" screen. Notifications and emails reach those screens this way (the W2 to-do).
- **In progress** (`active`, `extended`, `extension_pending`, `extension_declined`, `checkout_pending`), board WebTripActive:
  - Teal header with the road scene, "TRIP IN PROGRESS", time left (Carter One), return time.
  - Quick actions: Message, Directions, Extend, Get help.
  - **Your trip:** picked up time and place, return by, directions to the return spot.
  - **Kilometres:** included, rate after, odometer at check-in.
  - **Extras** the guest bought.
  - **Documents:** check-in photos (10), agreement, receipt.
  - **End your trip on your phone:** a QR card on a computer, **End trip** on a phone.
  - "Need more time?" with Extend trip, and "Accident or breakdown?".
  - `extension_pending` shows the request and the original return time (7b rule).
  - **Trip ending soon** (6d): show it as a banner on the trip page from the same time the app sends `return_soon`, with Start return / Ask for more time.
- **Past** (`completed`), board WebTripPast:
  - Review card, or "You rated …".
  - Trip summary: actual pickup and return, km driven from both readings, fuel out and in.
  - Check-in and return photos, opening in a lightbox.
  - Agreement and host card.
  - **Receipt** (`ReceiptLines`), plus the after-trip charges block when there is one. **No tax line. Hide Download PDF** (app answers, item 9).
  - Get help, **Book this ride again**.
- **Cancelled** (by the guest or the host) and **declined**: grey chip, what happened, the refund. For host-cancelled, use the WebTripChanges art with "See similar rides".
- **Message:** `POST /v1/conversations/booking/:bookingId`, then open that conversation in `/messages`. The old messages page is fine until W4.
- **Get help:** open Crisp with the first message filled in, "Trip RYR-4821 · [topic]". For after-trip charges, also call `POST …/after-trip-charges/help` (app answers, item 11).

## 3. Check-in and return in phone browsers

App sections 3–5 and 8. Boards: MobileCheckInStart, MobileCheckInPhoto, MobileCheckInSign, MobileTripStarted, MobileEndTrip.

This replaces the old `TripCheckInOutPage` / `CheckInConditionPhotos` flow completely. The old flow had wrong slots, no readings, signed twice and called `complete` early (PARITY C).
- **Desktop (≥ 768 wide and no touch):**
  - Check-in and return show the **WebCheckIn** handoff: three steps, a QR code to the same URL, and the app store badges.
  - The QR uses `publicWebOrigin`, so it points at fedev on fedev and rentyourride.ca in production.
  - Don't block a laptop with a webcam. Add a small "Continue on this computer" link under the QR.
- **Start screen (MobileCheckInStart):**
  - The numbered list of shots, "Start camera", "Upload photos instead", and the note "Photos are saved to the trip as you go."
  - **Use the app's order, not the order on that board** (the board's list is wrong). This is the API contract:
    1. Front
    2. Driver side
    3. Rear
    4. Passenger side
    5. Front seats
    6. Back seats
    7. Fuel gauge, then pick the level: E · ¼ · ½ · ¾ · F
    8. Odometer, then type the km (digits only, more than 0)
    9. Licence · front (guest check-in only)
    10. Licence · back (guest check-in only)
  - Guest return, host check-in and host return are steps 1–8.
- **Camera (MobileCheckInPhoto):**
  - `getUserMedia({ video: { facingMode: 'environment' } })`, full screen and dark, with the 10 (or 8) progress squares, "3 of 10", the step title and hint, yellow corner brackets, the step's stencil, the shutter and Redo.
  - Use the stencils from `design/redesign/03-trips/assets/`.
  - Flash uses the torch constraint where the phone supports it. Hide it otherwise.
  - Camera denied or unavailable: fall back to `<input type="file" accept="image/*" capture="environment">`, one shot at a time, with the stencil shown above the button. "Upload photos instead" goes straight there.
- **Photos:**
  - Resize in the browser to a 2048 px long edge, JPEG at 0.85.
  - Upload each one as soon as it's taken (`POST …/condition-photos/file`).
  - Keep the blob in IndexedDB until the upload succeeds, and retry on reconnect. A weak signal or a reload doesn't lose photos: reopening the URL resumes at the first missing shot.
  - When all are uploaded, attach them in order (`POST …/condition-photos {phase, uris}`) and send the readings (`POST …/readings {phase, fuel, odometerKm, photoCount}`). Calls and order exactly as the app.
- **Photos done (03f):** grid (tap to redo one), "Fuel ¾ · Odometer 48,210 km", the optional **Existing damage** note with close-ups (`POST …/lifecycle`), then **Next: sign the agreement**.
- **Sign (MobileCheckInSign):**
  - The short version: 7 rows from the trip's real values.
  - "Read the full agreement" goes to section 4.
  - Typed full name, shown in Carter One, and the checkbox.
  - **Sign and start my trip** is disabled until the name has 2 or more words and the box is ticked. Then call `POST …/agreement/sign {name}` and then `trip/start`.
  - Show **Trip started** only after both calls succeed. On an error, show it and stay on the page.
- **Trip started (MobileTripStarted):** `Celebration` with the trip-started scene and chips, then **Go to my trip**.
- **Host check-in:** the same camera flow with 8 steps. The host doesn't sign at check-in in the app, so don't add a sign step.
- **Return (guest):**
  - Steps 1–8 with fuel and odometer, then **End trip (MobileEndTrip)**: a checklist with real km driven, then **hold to end**.
  - Hold to end: a round ink button, with a yellow ring that fills over 1.4 s (the app's timing) and releases if let go early.
    - Mouse, touch, and holding Space or Enter all work. `navigator.vibrate` where available.
    - For screen readers, it's a normal button that opens an "End your trip?" confirm dialog.
  - Then `checkout/start` and `lifecycle {guestCheckedOutAt}`, as the app does. **No sign step on return.** **Never call `complete` from the guest's return:** the trip stays `checkout_pending` until the host's step (app answers, item 4).
  - Ending during `extension_pending` withdraws the request first, as in the app.
  - Then **Trip complete**, with **Rate your trip** / Not now.
- **Host return:** 8 photos and readings, then the return inspection (section 7).

## 4. Rental agreement (`/profile/trips/:bookingId/agreement`)

Board WebAgreement; app 4c.
- Content, in order:
  - Trip number.
  - The people: host and guest, licence verified.
  - The ride: vehicle, plate, colour.
  - The trip: times, place, km included, extras.
  - Condition at check-in: photo thumbnails, odometer, fuel, damage notes.
  - The short version.
  - The 7 numbered terms (Backend change 6 text, with "guest" for "renter").
  - Signatures.
- **Agreement record table:** one row per person, with Accepted terms, Check-in and Return, from the server's per-person fields.
  - When someone skipped their step, show "Didn't do check-in — the guest's photos are the record".
  - Old trips show their old `*Checkout*` signatures.
- Print-friendly: a print stylesheet with no header or footer chrome, so "Save as PDF" in the browser works. There is no server PDF yet.

## 5. Trip actions (guest)

Boards WebTripActions and WebTripChanges; app sections 7, 9, 11, 13. Each is a dialog on desktop (full screen on phones), with its result as a `Celebration`.
- **Extend (7a + Extensions 1–4):**
  - − / + days. The limit is the longest trip or the day before the next booking, with the line saying why.
  - Live `ReceiptLines`: days × rate, total-length discount, trip fee, total, km added, new return.
  - Note: "We'll hold $X on Visa ending 4417. You're only charged if [Host] approves."
  - **Request extension:** `extension/quote` then `extension`. If the hold needs 3DS, use the W2 3DS handling.
  - Then **Request sent** (7b). **Extension approved** (7c) and **not approved** (7d) open from the trip page when that status is new, and from notification links.
- **Review (9a/9b):**
  - Stars with the word under them, the app's compliment list, note, private note.
  - `POST …/reviews {role:'guest', rating, text, compliments, privateNote}`.
  - Then Review sent, with Done / Book this ride again.
- **Cancel (11a/11b):**
  - Optional reason chips, and the you-paid / refund card from `GET …/cancel-preview` (or "Refund: per the cancellation policy" if the preview fails).
  - Cancel trip (danger outline) / Keep my trip.
  - `POST …/cancel {cancelReason}`. **Live bug:** the old web sent `{}`.
  - Then **Trip cancelled** with the refund scene.
- **After-trip charges (13), `/profile/trips/:bookingId/charges`:**
  - "$65.45 after your trip", each charge with its formula, the inconvenience fee and the processing fee (10%, min $1), and "Charged [date] · Visa ending ….".
  - The photos the charges are based on (odometer and fuel at pickup and return, cleaning or smoking photo).
  - **Something's not right? Get help**, with "You can ask for help until …" (48 hours).
  - If no charges were added: the "No after-trip charges" state, as in the app.

## 6. Host trip pages

Boards WebHostRequest, WebHostTrip, WebHostTripStates; app 04-hosting 2–4 and 03-trips 12.
- **Booking request** (`pending_host`):
  - Reply countdown ring (orange under 1 hour).
  - Guest card with their message and newest host review.
  - The trip: days, pickup and return, delivery both ways.
  - Calendar check: Fits / conflict with **Accept disabled** / same-day turnover.
  - Extras the guest added.
  - **You earn** (`ReceiptLines`, same maths as `host-earnings.ts`).
  - Decline / **Accept**, and "Accepting means you agree to the rental agreement for this trip."
  - Accept → **Request accepted** scene.
  - Decline → the decline dialog with the reason radio list, sent with the decline call. **Live bug:** the old web sent `{}`.
  - Then **Request declined**, with Back to trips / Block those dates. Until W5 builds the calendar, Block those dates links to the current availability page.
- **Booking details** (confirmed, active, past):
  - Guest card (rating as a guest, licence verified, Message).
  - Handover times and place, extras the guest added.
  - **Your earnings** (`ReceiptLines`, 25% fee, extras in full, after-trip charges block, payout status and date).
  - Check-in and return photos, agreement, help, and Cancel this booking (the app's host cancel flow).
  - Host check-in and return buttons (QR on desktop, camera on phone).
  - **No-show:** after pickup time, the app's "Guest didn't show up" close (Dec 1 decision: treated like a late cancellation).
  - **Overdue and not closed:** orange "Return was due … · not closed yet" and Close this trip.
- **Extension request (host):** the app's 3a in a card.
  - Now → If you approve tiles, calendar check, "You earn for the extra day", "[Guest]'s card is held for $X".
  - Decline / **Approve**, then Extension approved (3b).
- **Report an issue (12d/12e):** compare with check-in photos, add after photos (upload like check-in), issue chips, what happened. `POST …/reports {issues, note, photoUris}` (issues is a string array, as the app sends it), then Report submitted.
- **Review the guest (4a/4b):** stars with words, the tags (`on_time`, `respectful`, `squeaky_clean`, `would_host_again`), public review, private note, "Reviews are shared when you both have reviewed, or after 14 days." `POST …/reviews {role:'host', …}` as the app sends it.

## 7. Return inspection and after-trip charges (host)

Board WebHostReturn; app 12b/12c. Opens after the host's return photos, and from the trip page while the 24-hour window is open.
- "Anything to charge?" and what happened, with the late time worked out like the app.
- **Readings:** pickup → return odometer and fuel, km driven vs included, Compare photos (side-by-side lightbox).
- **After-trip charges:** `ChargeSwitchRow` per charge, from `GET …/after-trip-charges/preview`.
  - Rows show only when they apply, and start on when the readings show it.
  - Cleaning and Smoking or pets start off and need a photo when turned on (take one or pick from the return photos).
  - Fuel with no prepaid-fuel price: the host types $1–$200 and a receipt photo is required.
  - Improper return: off by default, needs a short note, photo optional.
- **Summary:** "You get $X" and "[Guest] pays $Y (incl. trip and processing fees)", from the preview. **The client never computes the final amounts.**
- Time left in the 24-hour window.
- The button reads **Send $X in charges**, or **No charges, close trip**. Calls `POST …/after-trip-charges {items}`.
- Then **Trip closed**, with or without an amount. "Something damaged?" links to Report an issue.

## 8. Scenes

Reuse the app's scenes. They're already SVG + CSS in `design/redesign/03-trips/illustrations/` (source `p3_art.py`) and `04-hosting/illustrations/` (request accepted / declined). Port each to a React component with the same keyframes and timings, and put the real trip numbers in.
- One-shot scenes end on their final frame. Loops are for waiting states (extension requested, refund, report sent).
- `prefers-reduced-motion`: show the final frame, no confetti.
- Play only when the screen first appears.

## 9. Analytics

GA4, no personal data:
- `check_in_started`, `check_in_photos_done`, `agreement_signed`, `trip_started`;
- `return_started`, `trip_ended`;
- `extension_requested`, `review_submitted`, `trip_cancelled`;
- `after_trip_help`;
- host: `request_accepted`, `request_declined`, `after_trip_charges_sent`, `issue_reported`, `guest_reviewed`.

## Done when

- [ ] Every screen above matches its board at 1440, and the app PNG at 390, in light and dark.
- [ ] Keyboard and screen-reader basics work:
  - [ ] Segmented switches are tabs or radios.
  - [ ] Dialogs trap focus.
  - [ ] Hold-to-end has the confirm alternative.
  - [ ] Photo grids and lightboxes have labels.
- [ ] On fedev against bedev, with the guest and host QA accounts (`qa-host+s3@` and the W2 accounts):
  - [ ] Request → host accepts on the web, and separately declines with a reason.
  - [ ] Guest checks in on a **real phone browser** (iPhone Safari and Android Chrome): 10 photos, fuel, odometer, damage note, sign, Trip started.
  - [ ] A reload in the middle of check-in resumes.
  - [ ] Camera-denied fallback works.
  - [ ] Host check-in, 8 photos.
  - [ ] Extend: hold, then host approves on the web (captured), and another declined (released).
  - [ ] Guest return with hold to end, trip stays `checkout_pending`.
  - [ ] Host return and inspection: send charges, and the "No charges" path.
  - [ ] Guest sees the after-trip charges and Get help.
  - [ ] Both reviews.
  - [ ] Cancel with the preview.
  - [ ] Report an issue.
  - [ ] Saved (`awaiting_verification`) requests show in the list.
  - [ ] A trip signed in the app shows its agreement on the web.
- [ ] Desktop check-in and return show the QR. Scanning it on a phone opens the same trip (after log in if needed).
- [ ] Every email, SMS and push link found in the API lands on the right page.
- [ ] `npm run web:typecheck` passes.
- [ ] `W3-trips/BUILD-NOTES.md` (in the main checkout) has screenshots in `build-png/` and lists "Backend changes" (if any) and "Ship at cutover" items. "Ship at cutover" includes whether the QR / universal links open the app when it's installed (needs `apple-app-site-association` and `assetlinks.json` on rentyourride.ca).
