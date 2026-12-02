# Section 3 — Your trips: check in, drive, return

Designed Nov 30 2026. Michael approved the screens on the canvas ("Rent Your Ride — Redesign Concepts", row "3 · Your trips", plus the state screens in the results row). Read `../FOR-CLAUDE.md` first. Section 1 and 2 components (`Button`, `TextField`, `IconButton`, `ScreenHeader`, `TitleBlock`, `BottomActions`, `ResultScreen`, `TabBar`, `RideCard`, `Sheet`, `Chip`, `InstantBolt`, `useRiseIn`) are reused everywhere here.

Everything in this folder:

- `reference-png/` — 390 × 844 @2x (tall pages are full length). The numbers below match the file names.
- `screens/*.html` — the same screens, live. Open them in a browser and inspect sizes and colours. Buttons that change state (shutter, switches, hold-to-end, stars, + / −) work.
- `illustrations/*.html` — the nine animated scenes on their own, plus `p3_art.py`, the source that draws them (SVG + CSS keyframes; timings and easing are in `S3_CSS`).
- `assets/` — car stencils for the check-in camera (`stencil-*.png` are the current outlines, `stencil-*.svg` are the new ones: back seats, fuel gauge, odometer, licence front and back), and the sample photos used in the mocks.

Words: guests and hosts, never renter / owner / driver / customer. "Licence" (Canadian spelling). Money is CAD with cents when there are cents ($9.50, $123.00).

---

## 0. What changes overall

1. **The Trips tab becomes a list of trips** (sections 1a–1e) instead of the six-tile hub. Route name `RentalManagerScreen` stays. The six tiles move: Rental requests and Active rentals become the Upcoming tab; Rental history becomes the Past tab; Rental agreements open from each trip's Documents; Payouts opens from the Host Past card; List a new ride is the "Your rides" link and stays in Profile. Keep `RentalRequestScreen`, `ActiveRentalsScreen`, `RentalHistoryScreen` and `RentalAgreementsScreen` registered, because notifications and deep links open them, but make each one open the Trips tab on the matching Guest/Host + Upcoming/Past view.
2. **Check-in is 10 photos** with a typed odometer reading and a picked fuel level (section 3). Return is the same 8 car photos without the licence.
3. **The agreement is signed once, at check-in, with a typed full name** (section 4). The full agreement is one page with an agreement record (who signed, when, what each person photographed).
4. **After-trip charges**: the host can charge extra kilometres, fuel, cleaning, smoking or pets, a late return and an improper return, after the trip (sections 12b–13). New API (Backend changes 3–5).
5. **Animated moments** for trip started, extension requested / approved / declined, trip complete, review sent, trip cancelled, report sent and host trip closed (section 14).

---

## Shared building blocks (build once, in `components/ui/`)

- **`Segmented`** — the Guest / Host and Upcoming / Past switch. Capsule track `surface2`, selected pill `surface` with a soft shadow, 40 tall, 15 pt Nunito 800. Upcoming / Past show a count after the label ("Upcoming 4"). Animates the pill 220 ms; Reduce Motion jumps.
- **`TripCard`** — one trip in a list. Two sizes:
  - **Big** ("Happening now", 1a top): ride photo 16:9 with the status chip on it, ride name in Carter One 22, dates line, a 4-part progress bar (Booked · Check in · Drive · Return; done parts teal, current part teal with a pulse, later parts `separator`), two buttons (Trip details outline, End trip dark) or one (Start check-in).
  - **Row**: 64 × 48 photo, name, one line of detail, right side chip or amount, chevron. Faded at 50% with the reason for cancelled / declined trips.
- **`ProgressBar4`** — the 4-part bar above, standalone.
- **`ChargeSwitchRow`** — icon tile, title, one detail line (formula), amount, `Switch` (teal on). Used on the return inspection.
- **`ReceiptLines`** — label / amount rows with an optional grey detail line, a divider, a bold total. Used on Past trip, Host booking, After-trip charges.
- **`StatChips`** — the small grey capsules with an icon under a celebration title ("8 return photos", "Fuel ½").
- **`Celebration`** — `ResultScreen` with a scene on top: close or back button, the scene (310 pt wide), Carter One 28 title, body, optional `StatChips`, then `BottomActions`. Section 14 lists every use.

---

## 1. Trips tab

Replaces `screens/RentalManagerScreen.js` (route `RentalManagerScreen`, tab "Trips"). Large title "Trips", then `Segmented` Guest / Host (remember the last choice on the device), then `Segmented` Upcoming / Past.

**1a Guest · Upcoming** (`01a-trips-guest-upcoming.png`)
- **Happening now**: big `TripCard` for an active trip (status `active`, `extended`, `extension_pending`, `extension_declined`, `checkout_pending`). "Return by Sun, Nov 29 · 10:00 AM", progress at Drive. Buttons Trip details / End trip.
- **Waiting on**: rows for `pending_host` ("[Host] has 5 h 12 min to reply", the countdown from the 8-hour rule; orange under 1 hour) and `awaiting_verification` ("Checking your licence").
- **Coming up**: `confirmed` and `checkin_pending`, soonest first. Today's pickup shows "Start check-in" as a big card instead.
- Empty: **1e** (`01e-trips-empty.png`) — road scene, "No trips yet", Find a ride.

**1b Guest · Past** (`01b-trips-guest-past.png`)
- Stats card: trips, days on the road, rides tried.
- "Leave a review" card for the newest completed trip with no guest review (`guestReviewSubmittedAt` empty).
- Trips grouped by month, newest first: row with "You rated 5" or "Review due". Cancelled and declined faded with what happened ("Cancelled by you · refunded").
- After the last 3 months, older months and years fold into rows ("2025 · 6 trips") that expand.

**1c Host · Upcoming** (`01c-trips-host-upcoming.png`)
- Ride filter chips (All rides + one per listing) when the host has more than one ride.
- **Needs your reply**: `pending_host` with the countdown, Accept / Decline right on the row (same calls as `RentalRequestScreen`).
- **Today**: pickups and returns today, with the time. **On the road**: active trips with return time. **This week** and **Later**.
- "Your rides" link at the bottom (the existing listings hub).

**1d Host · Past** (`01d-trips-host-past.png`)
- "Earned in 2026" card with the total and a Payouts link (`PayoutsDashboardScreen`, or `PayoutEmptyStateScreen` like today).
- Months with their totals, each trip with what the host earned. "Show all 9 in October". Older periods fold like 1b.

Data: the existing `GET /v1/bookings?role=guest|host`, `useGuestBookings`, `filterBookingsForGuest` / `filterBookingsForHost`. Host earnings per trip: `hostReceiveCents` (25% fee, extras and delivery in full) plus after-trip charges the host received. Tapping a guest trip opens `GuestBookingDetailsScreen` (2 / 6 / 10 by status); a host trip opens `HostBookingDetailsScreen` (12a).

## 2. Upcoming trip (guest)

`02-upcoming-trip.png`. Restyles `GuestBookingDetailsScreen` for `confirmed` / `checkin_pending`: photo hero, "Confirmed" chip, "Your trip starts Nov 27" (Carter One), dates and ride, quick actions (Message, Directions, Agreement, Extend), "Check-in takes about 5 minutes" card with three steps (walk around the car, type your name to sign, get the keys), **Start check-in**, and "Do it with your host at pickup." Start check-in keeps the existing `POST /bookings/:id/checkin/start` and the reminder screens.

## 3. Check-in photos

`03a`–`03f`. Restyles the guest check-in capture (`GuestVehicleConditionPhotosScreen` + `PhotoShootScreen` flow `guestCheckIn`). Dark full-screen camera.
- Header: close, "Check-in photos", 10 small squares (done = teal with tick, current = yellow outline).
- "PHOTO 1 OF 10" (yellow, 13 pt, letter-spaced), step title Carter One 26, one hint line.
- Frame with yellow corner brackets and the stencil, shutter, Redo.
- Steps, in order:
  1. Front — `stencil-front.png`.
  2. Driver side — `stencil-driver-side.png`.
  3. Rear — `stencil-rear.png`.
  4. Passenger side — `stencil-passenger-side.png`.
  5. Front seats — `stencil-front-seats.png`.
  6. **Back seats (new)** — `stencil-back-seats.svg`.
  7. **Fuel gauge** — `stencil-fuel-gauge.svg`. After the photo, pick the level: chips E · ¼ · ½ · ¾ · F (`03c`). Required.
  8. **Odometer** — `stencil-odometer.svg`. After the photo, type the reading in km (`03d`). Required, digits only.
  9. **Licence · front** — `stencil-licence-front.svg`.
  10. **Licence · back (new)** — `stencil-licence-back.svg`, barcode side.
- **Done** (`03f`): 4-column grid of the 10 photos (tap to redo one), "Photos done", "Fuel ¾ · Odometer 48,210 km", optional **Existing damage** note (the current damage notes) with + to add close-ups, then **Next: sign the agreement**.
- **Return** (`TripComplete` flow, `GuestCheckoutScreen`): the same screen with steps 1–8 only ("PHOTO 1 OF 8"), fuel and odometer required again.
- **The host's own check-in and return** (`HostVehicleConditionPhotosScreen`, flows `hostCheckIn` / `hostCheckout`) use this same screen and the same 8 car steps (no licence). That replaces the host's current 6 steps.
- Readings are stored (Backend change 2). Keep the existing photo upload (`POST /bookings/:id/condition-photos/file`).

## 4. Rental agreement

**4a Short version** (`04a-agreement-short.png`, `04b-agreement-signed.png`). Restyles `GuestRentalAgreementScreen` + `GuestRentalAgreementSignScreen` as one screen:
- "The short version — What you're agreeing to for this trip."
- 7 rows (icon, title, one line):
  - Return by Nov 29, 10:00 AM — 30 min grace, then half a day or a full day + fees
  - Same spot you picked it up — Or a $50 improper return fee
  - Fuel — Same level, or the refuel cost + $10
  - Kilometres — 400 km included, then $0.25 a km (from `dailyKm` × days and `kmOverageFee`; "Unlimited kilometres" when that extra was bought)
  - Return it clean — Or a $150 cleaning fee + $10 inconvenience fee (hidden when prepaid cleaning was bought)
  - No smoking or pets — $150 fee + $10 inconvenience fee
  - Tickets and damage — Fines and the insurance deductible are yours
- "Read the full agreement" → 4c.
- **Sign with your full name**: field "Full name, as on your licence" (typed text shown in Carter One 24), checkbox "I've read the full rental agreement and I agree to it."
- **Sign and start my trip** is faded until the name is at least 2 words and the box is ticked. It saves the signature (Backend change 1) and starts the trip (existing `trip/start`), then opens **5 Trip started**.

**4c Full agreement** (`04c-agreement-full.png`, `screens/04c-agreement-full.html`). Restyles `CompletedRentalAgreementScreen` (and is what the guest reads from 4a): trip number, the people (host and guest with verified licence), the ride (vehicle, plate, colour), the trip (pickup / return times and place, km included, extras), condition at check-in (10 photo thumbnails, odometer, fuel, damage notes), "Your acknowledgment and terms" with the 7 numbered terms, then the signature.

**Agreement record** (bottom of 4c and of the PDF): a small table, one row per person:

| | Accepted terms | Check-in | Return |
|---|---|---|---|
| Guest | Nov 20, 3:12 PM (at booking) | Signed "Michael Okoye", Nov 27, 10:04 AM · 10 photos | Nov 29, 9:51 AM · 8 photos |
| Host | Nov 20, 4:01 PM (accepted request) | Nov 27, 10:02 AM · 8 photos | Nov 29, 10:05 AM · 8 photos · inspection sent |

- The guest accepts the terms when they book (Review and request checkbox now reads "I agree to the cancellation policy, the rental agreement and the terms."). The host accepts when they tap Accept (line under the button: "Accepting means you agree to the rental agreement for this trip.") or, for instant book, when they turned instant book on.
- If someone skips their step, the row says so instead of a time: "Didn't do check-in — the guest's photos are the record." The other person's photos and readings are then the condition record for both. The trip is not blocked.
- Terms text: update `constants/guestRentalAcknowledgmentTerms.js` (and the host copy if it mirrors it) to the 7 rules in Backend change 6.

## 5. Trip started

`05-trip-started.png`. New screen after Sign and start my trip, before the trip screen. `Celebration` with the **trip started** scene, "You're on your way!", "Your trip has started. Return the 2017 Ford Escape by Sun, Nov 29 · 10:00 AM.", chips Agreement signed · 10 photos saved · Fuel ¾, **Go to my trip**, note "Drive safe. Help is in your trip if anything comes up." Close also goes to the trip.

## 6. Trip in progress

`06a`–`06c` (+ `06a-…-dark`). Restyles `GuestBookingDetailsScreen` while active:
- Teal header with the road scene (same drawing as Home; day / night), "TRIP IN PROGRESS" with a yellow pulse, the time left in Carter One 44 ("1 day 22 hr"), "left · return Nov 29, 10:00 AM".
- White sheet: ride + trip number, quick actions (Message, Directions, Extend, Get help).
- **Your trip**: picked up (actual time), return by, the return address with directions.
- **Kilometres**: included, the rate after that, odometer at check-in. Note: "Your return photos record the final reading. Extra kilometres are charged after the trip."
- **Extras** the guest bought (prepaid fuel "Return it at any level", prepaid cleaning "No need to clean it").
- **Documents**: check-in photos (10), rental agreement (signed by you and the host), receipt.
- Bottom: **End trip** (dark) and "You'll take return photos, just like check-in."
- **6d Trip ending soon** (`06d-trip-ending-soon.png`): the existing late-return reminder restyled — orange countdown ring, "Heading back soon?", Start return / Ask for more time.

## 7. Extend

- **7a** (`07a-extend.png`): restyles `ExtendTripScreen` as a sheet: − / + days, new return time, extra cost, **Request extension** (existing `extension/quote` and `extension`).
- **7b Extension requested** (new, `07b`): `Celebration` with the **extension requested** scene (loops), "Request sent", "[Host] has been asked to extend your trip to Mon, Nov 30 · 10:00 AM. Until they approve, your return time stays the same.", chips "+1 day" and "$58 + fees if approved", Back to my trip / Message [Host].
- **7c Extension approved** (`07c`) and **7d declined** (`07d`): `Celebration` with their scenes. Declined keeps Get directions / Message host. Both open from the push notification and from the trip.

## 8. End trip and Trip complete

Restyles `GuestCheckoutScreen` end + `GuestCheckoutTripCompleteScreen`.
- **8a** (`08a-end-trip.png`): "Almost done", checklist (Return photos 8 of 8, Odometer and fuel "48,648 km · 438 km driven · Fuel ½", Keys returned), and the **hold to end** button: 150 round ink button, yellow ring fills over 1.4 s while held, releases if let go early, light haptic at the start and a success haptic at the end. VoiceOver: a normal button with a confirm alert.
- **8b Trip complete** (`08b-trip-complete.png`): `Celebration` with the **trip complete** scene, "Trip complete!", "You drove 438 km and [Host] has the keys. How was your trip?", chips 8 return photos · Fuel ½ · Keys returned, **Rate your trip** / Not now.

## 9. Review

- **9a** (`09a-review.png`): restyles `GuestHostReviewScreen`: host + ride line, "How was your trip?", 5 tappable stars (46 pt) with a word under them, compliment chips, optional note. **Keep the app's current compliment list and the private note field**; the PNG's chip labels are only examples.
- **9b Review sent** (new, `09b`): `Celebration` with the **review sent** scene, "Thanks for your review!", Done / Book this ride again.

## 10. Past trip (guest)

`10-past-trip.png`. `GuestBookingDetailsScreen` for `completed`: review card (or your rating), trip summary (actual pickup / return, km driven with both readings, fuel out / in), **Receipt** (`ReceiptLines`): daily rate × days, extras, trip fee, taxes, paid at booking; then after-trip charges with each charge, inconvenience fee, processing fee and the date charged; total. Download PDF. Check-in and return photos, agreement, host, Get help, **Book this ride again**.

## 11. Cancel

- **11a** (`11a-cancel-trip.png`): restyles the guest cancel step: reason chips (optional), you paid / refund card with the cancellation policy link, Cancel trip (danger outline) / Keep my trip. Same cancel call and refund rules as today.
- **11b Trip cancelled** (`11b`): `Celebration` with the **refund** scene.
- **11c Host cancelled** (`11c`): the existing art (Section 1 state art), See similar rides / Contact support.

## 12. Host

- **12a Booking details** (`12a-host-booking.png`): restyles `HostBookingDetailsScreen`: guest (rating as a guest, licence verified, Message), handover (pickup / return times and place), extras the guest added, **earnings** (`ReceiptLines`: daily rate × days, − Rent Your Ride fee 25%, extras in full, you earn), calendar, agreement, help, Cancel this booking.
- **12b Return inspection** (`12b-host-return-inspection.png`, live in `screens/12b-host-return-inspection.html`): opens after the host's return photos (`HostCheckoutScreen`). Title "Anything to charge?", what happened ("Amara returned your Escape on Sat, Dec 6 at 12:12 PM, 2 h 12 min after the 10:00 AM return time"), **Readings** card (odometer and fuel at pickup → return, km driven vs included, Compare photos), then the **After-trip charges** list (`ChargeSwitchRow`, rules in Backend change 4). Each row only appears when it applies, and starts on when the readings show it (extra km, lower fuel, late). Cleaning and Smoking or pets start off and need a photo when turned on. Under the list: "You get $123.00" and "Amara pays $157.05 (incl. trip and processing fees)", and the fine print. The button reads **Send $123.00 in charges**, or **No charges, close trip** when nothing is on. "Nothing is charged if you don't send within 24 hours."
- **12c Trip closed** (new, `12c`): `Celebration` with the **host trip closed** scene, "Trip closed", "Amara has been charged and notified. You get $123.00 in after-trip charges, on top of your trip earnings.", chips for the charges sent, See trip earnings / Back to trips, note "She can ask for help within 48 hours. We'll let you know if she does." With no charges: "Trip closed — Thanks for hosting [Guest]." and no amount.
- **12d Report an issue** (`12d`): restyles the host's report: compare with check-in photos, add after photos, issue chips (New damage, Low fuel, Needs cleaning, Late return, Other), what happened. Tickets and fines come through here later (fine + $10).
- **12e Report sent** (`12e`): `Celebration` with the **report sent** scene.

## 13. After-trip charges (guest)

`13-guest-after-trip-charges.png`. New screen, opened from the push / email ("[Host] added $65.45 in after-trip charges") and from the Past trip receipt. "$65.45 after your trip", ride and dates, each charge with its formula, inconvenience fee ("paid to [Host]"), processing fee ("10% of after-trip charges"), **Charged Nov 17 · Visa ending 4417**. The photos the charge is based on (odometer and fuel gauge at pickup and return, and any cleaning / smoking photo). **Something's not right? Get help** opens support chat with the trip attached, "You can ask for help until Nov 19, 9:48 AM" (48 hours).

## 14. Animated scenes

All nine are in `illustrations/` and drawn by `p3_art.py`. Build them like the Section 2 art (`components/illustrations/*Art.js`, react-native-svg + Reanimated). Same stage as the others: mint glow, slow dotted orbit, twinkling sparkles. One-shot scenes end on their finished frame; loops are for waiting states. **Reduce Motion shows the finished frame and no confetti.** Play each one only when the screen first appears.

| Scene | Screen | Plays |
|---|---|---|
| Trip complete — route draws on with the km tag, car drives in and parks in the dashed bay at the return pin (brake light, settle), keys fly to the host, check pops, confetti | 8b | once, 3.6 s |
| Trip started — headlights flash twice, keys swing, road starts moving under the car | 5 | flash once, then idle loop |
| Extension requested — return day flips 29 → 30, "+1 day", plane to the host, clock waits | 7b | 5 s loop |
| Extension approved — day flips to 30, "+1 day", check, confetti | 7c | once |
| Extension declined — 30 slides up and drops back, 29 shakes, dark ✕, return-date card | 7d | once |
| Refund — coins hop from the refund receipt back into the card, card glows | 11b | 4.8 s loop |
| Report sent — shutter flash, photo flies to the support shield, shield checks | 12e | 5 s loop |
| Review sent — five stars pop in along an arc, heart beats, confetti | 9b | once, then heart beat |
| Host trip closed — coins drop into the wallet, amount chip pops | 12c | coins loop, chip once |

Numbers on the scenes (km driven, dates, amount) come from the trip, not the sample values.

---

## Backend changes

1. **Agreement record.** Today `signAgreement` writes one `agreementSignedAt` / `agreementSignerRole` for whoever signs last, and the app also writes `guestRentalAgreementSignedAt` / `hostRentalAgreementSignedAt` / `…Checkout…SignedAt` through `PATCH lifecycle`. Make it per person and server-written: `POST /bookings/:id/agreement/sign { name }` stores `guestAgreementSignedAt` + `guestAgreementSignerName` (or the host pair) from the caller's role, plus the terms version. Store `guestTermsAcceptedAt` at booking (Review and request checkbox) and `hostTermsAcceptedAt` on accept / instant book. Return all of it in the booking DTO for the agreement record. Keep reading the old keys for old trips.
2. **Readings.** Store `checkIn` / `return` readings per person: `{ odometerKm, fuel: 'E'|'1/4'|'1/2'|'3/4'|'F', photoCount, at }` (e.g. `guestCheckInReadings`, `hostReturnReadings`). Lock a person's check-in readings once their agreement is signed, and their return readings once they end the trip. The guest's readings win; the host's are used when the guest skipped the step.
3. **After-trip charges.** `GET /bookings/:id/after-trip-charges/preview` (host) returns which charges apply and the amounts (Backend change 4). `POST /bookings/:id/after-trip-charges { items: [{ type, photoUris? , amountCents? }] }` (host only, once, within 24 hours of the trip ending, status `completed` or `checkout_pending`). The server recomputes every amount; the client never sends the price except the typed fuel amount when the ride has no prepaid-fuel price. It charges the guest's saved card off-session (the same customer and payment method as the booking, like extension charges), transfers the host share to their Connect account, saves the result on the booking (`afterTripCharges: { items, hostCents, guestCents, processingCents, tripFeeCents, chargedAt, stripeChargeId, transferId }`), and notifies the guest (push, in-app, email). Card declined: notify the guest to update their card, retry once a day for 3 days, then flag support. Nothing sent within 24 hours → nothing can be charged.
4. **Charge rules** (Michael, Nov 30):
   - **Extra kilometres** = (return km − pickup km − included km) × `kmOverageFee` (default $0.25). No inconvenience fee. Not offered with Unlimited km.
   - **Fuel** = missing quarters × (prepaid-fuel price ÷ 4) + $10 inconvenience fee. If the ride has no prepaid-fuel price, the host types the refuel amount. Not offered when prepaid fuel was bought.
   - **Cleaning** = $150 + $10, photo required. Not offered when prepaid cleaning was bought.
   - **Smoking or pets** = $150 + $10, photo required.
   - **Late return** (from the guest's end-trip time vs the booked return; approved extensions move the return time): under 30 min free; 30 min – 1 h 59 min = half the trip's average daily rate; 2 h – 24 h = the full average daily rate; each further started 24 h = another full day. Plus the 10% trip fee on that amount and a $20 inconvenience fee. The host gets the day amount less the 25% Rent Your Ride fee, plus the $20.
   - **Improper return** = $50 when the ride isn't returned to the agreed spot, is abandoned, or the guest stops responding.
   - The host gets every charge and every inconvenience fee in full (late-return day after the 25% fee; the $50 improper return fee goes to the host). The guest also pays a **processing fee of 10% of all after-trip charges (minimum $1.00)**, kept by Rent Your Ride with the trip fee and the 25%.
   - Example (default on 12b): km $9.50 + fuel $40 + $10 + late $58 at 25% off ($43.50) + $20 → host gets $123.00. Guest pays $9.50 + $50 + $78 + 10% processing $13.75 + trip fee $5.80 = $157.05.
5. **Help window.** `POST /bookings/:id/after-trip-charges/help` within 48 hours of the charge opens a support conversation with the charge attached. Support can refund one item or all of it from admin (Stripe refund + transfer reversal).
6. **Terms text.** Replace the 7 acknowledgment terms:
   1. Return it clean: $150.00 plus an inconvenience fee of $10.00 and a processing fee.
   2. No smoking or animals: $150.00 plus an inconvenience fee of $10.00 and a processing fee.
   3. Tickets and fines: the fine amount plus an inconvenience fee of $10.00.
   4. Same fuel or charge: the refuel value plus an inconvenience fee of $10.00 and a processing fee.
   5. Return on time: "Returning the vehicle late is not permitted without the host's approval. After a 30-minute grace period, a return 30 minutes to 1 hour 59 minutes late is charged half of the trip's average daily rate, and a return 2 hours or more late is charged the full average daily rate, each plus the trip fee, an inconvenience fee of $20.00 and a processing fee."
   6. Return it to the right spot: "The vehicle must be returned to the agreed location. If it is returned somewhere else, abandoned, or the renter stops responding, an improper return fee of $50.00 plus a processing fee will be charged, in addition to any other charges." (Write "guest" instead of "renter" in the app copy.)
   7. Insurance deductible: "The insurance deductible for any damage incurred on the vehicle while in possession of the guest must be paid by the guest."
   The "stay in the province" rule is removed. Every $25 inconvenience fee becomes $10.

Deploy to bedev only. Add tests for the charge maths (the example above, unlimited km, prepaid fuel, 29 min / 31 min / 2 h / 26 h late, minimum processing fee).

## Decisions (made, don't reopen)

- Host decides per trip whether to charge; charges are optional and can be waived.
- Inconvenience fees go 100% to the host. Processing fee 10% (min $1) to Rent Your Ride.
- Smoking or pets and cleaning are each $150 + $10. Tickets are fine + $10.
- Late return as above. Returns over 24 hours late: each further started day is another full day (default, Michael can change it).
- Improper return $50, to the host in full (default, Michael can change it).
- 10 check-in photos (back seats and licence back added). Return is 8. Hosts do the same 8.
- Typed full-name signature, signed once at check-in. No finger signature.
- The ride doesn't have to stay in the province.
- Fuel price for the fuel charge = the ride's prepaid-fuel price for a full tank; without one the host types the amount.

## Not in this section

Host extension approval screen, host reviews guest and the host's Hosting tab keep their current look until Section 4 (Hosting). Keep their logic working with the new statuses and routes.

---

## Answers to the 3-0 review (Nov 30)

These override anything above that says otherwise.

**Conflicts**

1. **Photos.** Yes: check-in becomes 10 (back seats and licence back added), return is the 8 car steps with no licence, and the host does the same 8 car steps for check-in and return. The unused 6-step host list goes away.
2. **Sign once.** The agreement is signed once, at check-in, with the typed name and the checkbox. The checkbox replaces "scroll to the end". The return no longer has a sign step. Old trips still show their `*Checkout*` signatures.
3. **Terms.** As in Backend change 6. Review and request checkbox: "I agree to the cancellation policy, the rental agreement and the terms." Host Accept line: "Accepting means you agree to the rental agreement for this trip." Instant book toggle line: "With instant book on, you agree to the rental agreement for every instant booking."
4. **Ending the trip.** `checkout/start` is allowed from `active`, `extended`, `extension_declined` and `extension_pending`. Ending during `extension_pending` withdraws the request first (no charge, host told "[Guest] ended the trip, so the extension request was withdrawn."). The new app always goes through `checkout_pending`, then `complete` when both have ended (or when one has and the other's step is skipped, see 12). Keep `complete`'s old allowed list only for older app versions. Stop the sync helper from swallowing an invalid transition: show the error.
5. **Payout.** Leave the trip payout as it is (at `active`). After-trip charges are a second off-session PaymentIntent on the guest's saved card and a second Connect transfer from that charge (`source_transaction`). Store both ids on `afterTripCharges`.
6. **Photos per person.** The server stores per-person lists from the caller's role: `guestCheckInPhotos`, `hostCheckInPhotos`, `guestReturnPhotos`, `hostReturnPhotos`. Keep appending to `conditionPhotosPre` / `conditionPhotosPost` too, so old screens and old app versions keep working.
7. **Push taps.** Build it in this section. Every booking push carries `{ bookingId, type }`. A tap opens the trip for the person's role (`GuestBookingDetailsScreen` / `HostBookingDetailsScreen`). These types open their own screen on top: `extension_approved` → 7c, `extension_declined` → 7d, `after_trip_charges` → 13, `booking_cancelled_by_host` → 11c, `return_soon` → 6d, `inspection_ready` (host) → 12b. Email and SMS links stay as they are.
8. **Deep links.** Nothing new beyond push taps.
9. **Receipt.** No tax line (the API doesn't charge one). No PDF in this section: hide Download PDF.
10. **Report an issue.** Build the screen (12d) and `POST /bookings/:id/reports { type, note, photoUris }` (host or guest): saves to `lifecycle.reports[]`, posts a booking system message ("[Host] reported an issue"), and notifies support the way support is notified today. Then Report sent (12e).
11. **Get help.** Opens the existing support chat (email if chat isn't available, same as Section 2) with the first message filled in: "Trip RYR-4821 · [topic]". For after-trip charges it also calls the help endpoint (Backend change 5) so support sees the charge.
12. **Cancel.** Build the reason chips (optional, sent as `cancelReason`, stored in lifecycle) and the you-paid / refund card using the same refund calculation the cancel call uses today. If the app can't show the refund before cancelling, show "Refund: per the cancellation policy" instead of an amount.
13. **Trip status for lists.** Don't use the 24-hours-after-end rule. Past = `completed`, `cancelled`, `declined`. An active trip past its return time stays in Happening now with "Return was due 2 h ago" in orange.

**Unclear items**

1. **Instant book.** On each instant booking, store `hostTermsAcceptedAt` = the booking's creation time and `hostTermsAcceptedVia: 'instant_book'`. Rides that were already instant: same rule from now on (old bookings show "Accepted by instant book"). Turning instant book off later changes nothing on existing bookings.
2. **Terms version.** `RENTAL_TERMS_VERSION = '2026-11-30'` in one shared constant (app and API). Change the date whenever the terms text changes. Store it with every acceptance and signature.
3. **24-hour charge window** starts when the host ends their return. If the host never does their return, it starts at the guest's end time. If neither ends, it starts at the booked return time. The inspection screen shows the time left.
4. **Improper return.** The host's choice: always shown, off by default, needs a short note ("Left at the mall on Kenaston") and optionally a photo. The app doesn't check location.
5. **Fuel with no prepaid-fuel price.** The host types the refuel total from the receipt ($1 to $200) and adds a receipt photo (required). Then + $10. Quarters are only used when there is a prepaid-fuel price.
6. **Late clock and extensions.** Late is measured against the last approved return time. While an extension is pending, the original return time applies (the trip screen keeps showing it, matching 7b). If it's approved, the new time applies, including to a return made while it was pending. If the guest ends during pending, the request is withdrawn (conflict 4), so the original time applies. If the server moves the return time when the request is made, change it to move only on approval.
7. **Taxes.** None (see 9 above).
8. **PDF.** Later, server-side. Not in this section.
9. **Charge photos.** Cleaning and Smoking or pets need one photo taken on the inspection screen (or picked from the host's return photos). Improper return and fuel-by-receipt as above.
10. **Guest skipped check-in.** The host's readings and photos are the record. That is what "the guest's readings win" means: the guest's are used when they exist, otherwise the host's.
11. **Review compliments and private note.** Send them: extend `POST /bookings/:id/reviews` to accept `compliments: string[]` (the app's current list) and `privateNote` (visible only to the host and support). Add them to the review DTO. Don't route them through `PATCH lifecycle`.

**Also**

- Enforce the reading locks and the per-person keys on the server: `PATCH lifecycle` must ignore the new server-written keys (`*AgreementSigned*`, `*TermsAccepted*`, `*Readings`, `*Photos` per person, `afterTripCharges`, `reports`).
- `expo-haptics` is approved. Add it, pod install, rebuild.
- Keep the order you proposed: shared pieces and scenes, then API changes 1–2, then screens, then the charges API, then the host screens.

---

## Extensions (Michael, Nov 30, after the 3-4 build)

1. **No 14-day cap.** Remove `Math.min(14, …)` in `ExtendTripScreen`. The limit is the first of:
   - the host's longest trip setting (`extras.longestTrip`), counted on the whole trip (original days + extra days);
   - the day before the ride's next booking or blocked day (check the calendar on the server too, in `requireBookingForExtension`, so an extension can never overlap another booking).
   The + button stops at the limit, and a line under the box says why: "Available until Tue, Dec 9 · next booking" or "Longest trip for this ride: 30 days". With no limit, no line.
2. **Discounts use the total trip length** (Michael's decision). The extra days get the weekly or monthly rate when original + extra days reach 7 or 28 and the host set that discount. Same `quote` rules as booking.
3. **Price breakdown in the sheet** (same `ReceiptLines` as Review and request), updating as the days change:
   - $58 × 3 days — $174.00
   - Weekly discount (8-day trip, 10%) — −$17.40 (only when it applies)
   - Trip fee (10%) — $15.66
   - Total — $172.26
   - Kilometres added — 600 km (200 km a day × 3), or "Unlimited" when the trip has unlimited km
   - New return — Thu, Dec 3, 10:00 AM
4. **Hold, then charge on approval** (Michael's decision). At request: a manual-capture hold on the guest's saved card for the total (like the booking pre-auth). Host approves: capture it and move the return time. Host declines, or the guest withdraws by ending the trip: release the hold, nothing charged. The return time only moves on approval (answers, item 6). The note under the button: "We'll hold $172.26 on Visa ending 4417. You're only charged if [Host] approves." The 7b chip becomes "$172.26 if approved".
5. The host's share of an approved extension follows the normal rule: daily total after the discount, less the 25% Rent Your Ride fee.
