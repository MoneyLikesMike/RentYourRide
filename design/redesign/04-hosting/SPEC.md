# Section 4 — Hosting: requests, list your ride, get paid

Designed Dec 2 2026. Michael approved the screens on the canvas ("Rent Your Ride — Redesign Concepts", row "4 · Hosting", 29 boards). Read `../FOR-CLAUDE.md` first. Section 1–3 components are reused everywhere here: `Button`, `TextField`, `IconButton`, `ScreenHeader`, `TitleBlock`, `BottomActions`, `ResultScreen`, `Celebration`, `Sheet`, `Chip`, `Segmented`, `ReceiptLines`, `StatChips`, `InstantBolt`, `useRiseIn`.

Everything in this folder:

- `reference-png/` — 390 wide @2x. Tall pages are full length. The numbers below match the file names. Extra PNGs show other states of the same screen (smart pricing off, set hours, by day, approve requests, extras off, snoozed).
- `screens/*.html` — the same screens, live. Open them in a browser and inspect sizes and colours. Switches, chips, segmented controls, stars, tags, + / − and calendar days work.
- `illustrations/*.html` — the scenes on their own, plus `p4_art.py`, the source that draws the seven new ones (SVG + CSS keyframes; timings and easing are in `S4_CSS`). The host extension-approved and review-sent scenes reuse Section 3's `p3_art.py`.
- `assets/` — vehicle type icons, the 12 feature icons, the extras icons, the photo stencils and sample photos used in the mocks. They're the same files as `assets/icons` in the app; copy them only if a name is missing (Metro can't require `@3x` names, so copy with a plain name).

Words: guests and hosts, never renter / owner / driver / customer. "Licence" (Canadian spelling). Money is CAD with cents when there are cents ($43.50). **Never name a rental company in the app** (smart pricing says "the big rental agencies" or "the rental counter").

---

## 0. What changes overall

1. **The Hosting hub becomes "Your rides"** (1): earnings this month, a payout-setup banner when Stripe needs something, one card per ride (Listed / Snoozed / Draft with progress), List another ride.
2. **The booking request shows everything a host needs to decide** (2a): reply countdown, who the guest is, the trip, delivery both ways, extras, a calendar check and the full "You earn" breakdown. Accept / Decline have result screens with scenes (2b–2d).
3. **The host side of extensions and reviews is redesigned** (3a–4b).
4. **List your ride is 8 steps** (6–13) with one progress header: Your ride · Photos and video · Describe it · Price · Extras and delivery · Hours and availability · How guests book · Get paid. Then Preview → Publish → Verify → You're live (14).
5. **New:** smart pricing, delivery that covers pickup at the end too, a price on every extra, pickup and return hours (including 24 hours), notice down to "Right away", time between trips, a real calendar with same-day turnovers, a muted listing video, check-in / check-out instructions, a Stripe Custom connected account form, and a guest-view preview of the listing.

---

## Shared building blocks (build once, in `components/ui/`)

- **`HostStepHeader`** — back button, "Step 4 of 8 · Price" (13 pt Nunito 800, `textSecondary`), "Save and exit" (14 pt 800, saves the draft and returns to Your rides), then 8 bars (4 tall, 4 gap, done = teal, rest = `separator`). Stays pinned while the step scrolls.
- **`SwitchRow`** — icon tile (48, mint, 14 radius) or icon box (40, 12 radius), title (16 pt 800), one detail line, `Switch` on the right (teal on). When on, the content under it (explanation + price) opens with a 200 ms height animation.
- **`MoneyField`** — grey capsule field (58 tall, radius 18): small label, then "$" in `textSecondary` + the amount (18 pt 800) + a suffix ("/day", "per trip", "/km"). Optional help line under it.
- **`ChoiceChips`** — single-select chips, 38 tall, selected = ink background with white text, others = white with `separator` border. Wraps.
- **`ExplainBox`** — mint box (radius 18): icon tile + teal title, then check-mark bullets (14 pt). Used for "Why go 24 hours?", "Last-minute trips" and the extras explanations.
- **`EarnLine`** — the mint "Guests see / You earn" card on Price.
- **`GuestCard`** — avatar, name, ★ rating · trips as a guest · joined year, verified chips (Licence verified, Phone, Email), message bubble, "What hosts say" quote, Message + Profile buttons. Used on the request and extension request.
- **`MonthCalendar`** — the calendar in 11b (7 columns, 62-tall day cells, radius 14; see section 11). A small read-only version (30-tall cells) is on step 6.

---

## 1. Your rides

`01-your-rides.png`. Replaces the Hosting hub (`ListingsScreen` and the "Your rides" link from Trips and Profile). Large title "Your rides", subtitle.

- **Payout banner** (orange `#FDE3C8`, only when Stripe `requirements.currently_due` or `past_due` isn't empty): "Finish payout setup · Stripe needs a photo of your ID before it can send $160.50." → 13d.
- **Earned in December** dark card: total (Carter One 40), "4 trips · ★ 5.0", Payouts › (`PayoutsDashboardScreen`).
- **Ride cards**: 92 × 70 photo, name, price line ("Smart price · $54–$66 a day" or "$58 a day"), status chip: **Listed** (+ "Instant book" with the bolt), **Snoozed until Dec 20**, or **Draft** with a progress bar "5 of 8 steps done · Continue" (opens the first unfinished step). Tap → Manage a ride (15).
- Bottom: **List another ride** (outline, plus icon) → 5.

## 2. Booking request

**2a** `02a-booking-request.png`. Restyles the host request screen (today `RentalRequestScreen` → Trips; the row in Trips · Host · Needs your reply opens this).
- **Reply countdown**: ring + "Reply in 7 h 12 min" + "If you don't reply, the request is cancelled and Amara isn't charged." From the 8-hour rule (`host-reply-time.ts`), or the pickup time if that's sooner (Backend change 4). Orange under 1 hour.
- **GuestCard** with the guest's message and the newest host review of this guest (if any).
- **The trip**: "2 days" chip; Pickup (day, time, and "Delivered to 123 Corydon Ave · 4.2 km from your ride" when delivery was chosen, else the pickup spot); Return ("You pick it up from Amara at the same address" with delivery); **Delivery both ways** ("You drop it off and pick it up. She pays the $30 delivery fee."); **Your calendar is free** + "Fits" chip, or "Conflicts with Jordan's trip" in red with Accept disabled, or "Jordan returns at 10 AM that day · 4 h before" for a same-day turnover.
- **Extras she added**: one row per extra with what it means for the host.
- **You earn**: `ReceiptLines` — $58 × 2 days $116.00; Rent Your Ride fee −$29.00 "25% of the daily rate"; each extra "paid to you in full"; Delivery, both ways; **You earn $347.00** "Paid out the day after the trip ends". Same maths as `host-earnings.ts`.
- Bottom: Decline (outline) · **Accept** (glow), and "Accepting means you agree to the rental agreement for this trip." (Section 3 Backend change 1 stores `hostTermsAcceptedAt`.)

**2b Request accepted** `02b-request-accepted.png` — `Celebration` with the request-accepted scene, "Trip confirmed!", body with the pickup time, chips "Dec 4 – 6 blocked" and "You earn $347.00", See the trip / Message Amara, "We'll remind you both the day before."

**2c Decline** `02c-decline-request.png` — `Sheet`: "Decline Amara's request?", "She isn't charged…", reasons (radio list): The dates don't work any more · The ride needs repairs · I'm not comfortable with this trip · Something else ("Only Rent Your Ride sees this"), the search-ranking hint, **Decline request** (danger) / Keep the request. Send the reason with the existing decline call (Backend change 5).

**2d Request declined** `02d-request-declined.png` — request-declined scene, "Request declined", Back to trips / **Block those dates** (→ 11b on that month).

## 3. Extension request (host)

**3a** `03a-extension-request.png`. Restyles the host side of extensions (today inside `HostBookingDetailsScreen` / the push). GuestCard with the guest's note; **New return time**: two tiles "Now · Sat, Dec 6 · 10 AM" → "If you approve · Sun, Dec 7 · 10 AM" (mint); calendar check ("Dec 7 is free · Nothing else is booked before Dec 9" / conflict / turnover buffer); **You earn for the extra day** ($58 − $14.50 = $43.50, from `extension-quote.ts`); "Amara's card is held for $63.80. It's only charged if you approve."; "Reply before her current return time…". Decline / **Approve**. Same approve / decline calls as today.

**3b Extension approved** `03b-extension-approved.png` — Section 3's extension-approved scene with the real days, "Extension approved", chips "Dec 7 blocked", "+$43.50".

## 4. Host reviews the guest

**4a** `04a-review-guest.png`. Restyles `HostGuestReviewScreen`: guest avatar + "2017 Ford Escape · Dec 4 – 6", "How was Amara as a guest?" (Carter One 28), 5 stars (46 pt, tap to set, word under them: Not great · Could be better · Okay · Good · Amazing), "What stood out?" tags **On time · Respectful · Squeaky clean · Would host again** (multi-select, keep the current keys `on_time`, `respectful`, `squeaky_clean`, `would_host_again`), public review ("other hosts see this"), private note ("only Amara sees this"), "Reviews are shared when you both have reviewed, or after 14 days." Submit review.

**4b Review sent** `04b-review-sent.png` — Section 3's review-sent scene, "Thanks for your review!".

## 5. List your ride — landing

`05-list-your-ride.png` (+ `-20-days`). Replaces `ListRideLanding1–3Screen` with one screen. "Earn with your ride", "Hosts in Winnipeg with an SUV like yours earn about this much:", the **earn** scene with the amount chip, **Days booked a month** stepper (1–30, default 12) → amount = days × suggested daily price × 0.75 (the suggested price comes from the smart-price endpoint for the city and vehicle class, or $59 before the VIN is known), the fine print, **How it works** (3 numbered steps), the protection card, **List your ride** (glow).

## 6. Step 1 — Your ride

**6a VIN** `06a-step1-vin.png`. Replaces `ScanVINScreen` / `TypeVINScreen` / `WhereIsMyVINScreen` (keep that one as the "Where do I find my VIN?" link) / `VINAlreadyExistsScreen` (keep as the error state). The **VIN scan** scene loops while the screen is open. **Scan the VIN** (dark, opens the existing scanner), "or type it", VIN field with **Look up** (existing `vin-decode.service.ts`), then the **Found** card (photo, "2017 Ford Escape", "SE · 4WD · 1.5 L EcoBoost", the VIN). Continue.

**6b Details** `06b-step1-details.png`. Replaces `TellUsAboutYourRideScreen1`: Type tiles (Car, SUV, Truck, Van, RV, Moped — the vehicle icons in assets), Transmission (Automatic / Manual segmented), Fuel chips (Gas, Diesel, Hybrid, Electric), Colour swatches (White, Black, Grey, Silver, Blue, Red, Green, Other), Licence plate ("Never shown to guests. It goes on the rental agreement."), Odometer range chips, the salvage checkbox ("It has never had a salvage or rebuilt title."), pickup address + map ("Guests see the area until you accept…" — existing `approximate-location.ts`). Trim / style stay optional in the found card. Same fields as today.

## 7. Step 2 — Photos and video

`07-step2-photos-video.png`. Replaces `ShowOffYourRideScreen` + the host flow in `PhotoShootScreen` (`HOST_PHOTO_STEPS`).
- **Six guided photos**, in this order: **1 Front, 2 Back, 3 Driver side, 4 Passenger side, 5 Front interior, 6 Back interior** (2-column grid, 104-tall tiles). Done = the photo with a teal tick; photo 1 carries a "Cover" label. Next one = yellow border with its stencil; later ones = dashed with the stencil faded. Stencils: `stencil-front.png`, `stencil-rear.png`, `stencil-driver-side.png`, `stencil-passenger-side.png`, `stencil-front-seats.png` (both interior steps; use the Section 3 back-seats SVG for 6 if it looks better).
- Button **Take photo 4 · Passenger side** opens the camera on the next missing step.
- **More photos (optional)**: any number from the camera roll (`expo-image-picker`, multi-select). Shown as a 3-column grid with a "Camera roll" add tile.
- **Add a short video**: up to 30 seconds, Record or Camera roll. It always plays **without sound** (strip the audio track on upload or store `muted: true` and never unmute). Thumbnail with ▶ and duration.
- "Drag photos to change the order. The first one is your cover." Continue needs the 6 guided photos.

## 8. Step 3 — Describe it

`08-step3-describe.png`. Replaces `DescribeYourRideScreen`: Description (1,000 characters, counter), **Features** 3-column grid with the 12 old icons and keys (navigation, bluetooth, backUpCamera, heatedSeats, snowTires, allWheelDrive, remoteStart, audioInput, usb, petFriendly, convertible, sunroof) — selected = mint tile, teal border, tick; **Check-in instructions** ("Where to find the ride and the keys"); **Check-out instructions** ("Where to leave it"); "Guests see check-in and check-out instructions after you accept, and again on the day of the trip."

## 9. Step 4 — Price

**9a** `09a-step4-price.png` (+ `-own-price`). Replaces `PricingSetupScreen`.
- **Smart pricing** `SwitchRow` (on by default): "Stays below the big rental agencies in Winnipeg". When on: the **smart-price** scene (bars labelled Agency A / B / C and You — never real names), "Your price this week $54 – $66", How it works (→ 9b), **Never below** / **Never above** `MoneyField`s. When off: **Daily price** `MoneyField` with "Similar SUVs in Winnipeg: $54 – $66 on Rent Your Ride, $66 – $72 at rental agencies."
- **Longer trips cost less**: Weekly · 7+ days and Monthly · 28+ days. With smart pricing they're set by it ("Smart · below agency weekly rates", 12% / 30% shown read-only); without, the host sets them (10% / 25%).
- **Kilometres**: included per day chips (100 / 200 / 300 / 400 km) and **Each extra kilometre** `MoneyField` ($0.25 default, the `kmOverageFee` used by after-trip charges).
- **EarnLine**: "Guests see $54 – $66 / day · Plus the 10% trip fee" and "You earn $40.50 – $49.50 / day · After the 25% Rent Your Ride fee".

**9b Smart pricing — how it works** `09b-smart-pricing.png`. The smart-price scene, "Always a better deal than the rental counter", four rows (We check the rental agencies · We price you below them · We follow demand · Your limits always win), **How much below the agencies?** chips 5% / 10% / 15% (default 10%), "Your price this week" bar chart (Mon–Sun), the weekly and monthly discounts card. Use smart pricing / Set my own price.

## 10. Step 5 — Extras and delivery

`10-step5-extras-delivery.png` (+ `-all-off`). Replaces `ExtrasSetupScreen` and the delivery price on `PricingSetupScreen`. Each extra is a `SwitchRow`; when on it shows what it means and a `MoneyField`. Every extra is paid to the host in full.
- **Delivery** — "You bring it to the guest and pick it up after". A three-step strip **Drop-off (at the start) → The trip → Pickup (at the end)**, **Delivery price, both ways** ($30, "One price covers drop-off and pickup."), **How far you'll go** chips 5 / 10 / 15 / 25 km, "Guests enter the address at checkout…".
- **Prepaid fuel** — "Guests return it at any fuel level". What guests get / what you do. **Prepaid fuel price** ($80, "About what a full tank costs. We also use it to work out fuel charges when a guest without prepaid fuel returns it low.").
- **Unlimited kilometres** — "No daily kilometre limit for the guest". What guests get / without it (the daily limit and the extra-km fee from step 4). **Unlimited kilometres price** ($150).
- **Prepaid cleaning** — "Guests can skip cleaning before return". **Prepaid cleaning price** ($50).

## 11. Step 6 — Hours and availability, and the calendar

**11a** `11a-step6-hours-availability.png` (+ `-set-hours-right-away`, `-hours-by-day`). Replaces `AvailabilitySetupScreen` and `AvailabilityLandingScreen`.
- **Pickup and return hours** — segmented **Open 24 hours** (default) · **Set hours** · **By day**.
  - Open 24 hours: "Guests can pick up and return any time, day or night." + `ExplainBox` "Why go 24 hours?" (early flights, late arrivals and night shifts can book; shows up in more searches; works best with a lockbox or remote unlock).
  - Set hours: Pickups From / Until, Returns From / Until (time pickers, 30-minute steps).
  - By day: Mon–Sun rows with the hours or "Closed", Edit opens the pickers for that day.
  - With Set hours / By day: "Guests can only choose pickup and return times inside these hours."
- **Notice before a trip** — chips **Right away**, **30 min** (default), 1 hour, 3 hours, 12 hours, 1 day, 2 days. The line under it changes ("Guests can book a trip that starts as soon as they finish checkout." / "…sooner than 30 minutes from now."). Right away and 30 min show the `ExplainBox` "Last-minute trips".
- **Time between trips** — chips None, 1 hour, **2 hours** (default), 3 hours, Next day. "Time to check, clean and refuel. A guest can pick up the same day another returns, as long as it's at least this long after."
- **Trip length** — Shortest (default 1 day) and Longest (default 30 days) steppers. "Extensions follow these too." The daily km limit moved to step 4.
- **Your calendar** — the small read-only month and "Open calendar" (→ 11b).

**11b Calendar** `11b-calendar.png`. Replaces `CalendarScreen` for hosts (opened from Manage a ride, step 6 and 2d). Ride switcher, "December 2026" (Carter One 24) with ‹ ›, "Tap a day to block it. Tap a booked day to see its trips."
- `MonthCalendar` cells: **open** = white, `separator` border, the day's price under the number (smart price, or the daily price); **blocked by you** = hatched grey, number struck through, "Blocked"; **booked** = a continuous bar across the trip's days with the guest's name on the first day, rounded at the trip's ends and at week edges. Back-to-back trips alternate teal `#3AAFA9` and dark teal `#1F6F68` so they read as two trips. Past days faded.
- **Same-day turnover**: the day is split on a 112° diagonal — the returning trip's colour, a white gap, the next trip's colour — with a yellow "2" badge and the new guest's name. Legend: Booked · Same-day turnover · Blocked · Open.
- Tap an open day → blocked (and back). Saving is immediate (optimistic, revert on error). Booked days can't be blocked.
- **Coming up**: each trip ("Jordan · Dec 12 – 14 · Returns Mon, Dec 14 at 10:00 AM", "Priya · Dec 14 – 16 · Picks up Dec 14 at 2:00 PM · same day Jordan returns") with View, and the blocked ranges ("Dec 20 – 24").
- **Away for a while?** card → Snooze on Manage a ride.

**11c Day sheet** `11c-calendar-same-day-turnover.png`. Tapping a booked day opens a `Sheet`: "Mon, Dec 14", chip "2 trips · same-day turnover", a timeline — **10:00 AM Jordan returns** (check-out photos, keys back) → **to 12 PM Your 2 hours between trips** (grey dot: "No one can book in this window.") → **2:00 PM Priya picks up** — the "If Jordan runs late" card (we text Priya right away; Jordan pays the late-return fee, which goes to you), and buttons to both trips. A day with one trip shows just that trip's pickup or return.

## 12. Step 7 — How guests book

`12-step7-how-guests-book.png` (+ `-approve-requests`). Two selectable cards (radio, teal border when selected):
- **Instant book** (bolt, "Most trips" yellow chip): Guests book straight away. You don't have to reply. · Only for your open dates and inside your hours, notice and trip-length rules. · Rides with instant book usually get about twice as many trips.
- **Approve each request** (chat icon, "You decide on every trip"): You get a request with the guest's profile and reviews. · You have 8 hours to accept or decline. If you don't reply, it's cancelled. · The guest isn't charged until you accept.
- "Every guest is verified either way" card, then the agreement line, which changes with the choice: "With instant book on, you agree to the rental agreement for every instant booking." / "Accepting a request means you agree to the rental agreement for that trip." Stored as `listing.instantBooking`.

## 13. Step 8 — Get paid (Stripe Custom connected account)

Replaces `GetPaidLandingScreen`, `GetPaidStep1–3Screen`.

**13a Your details** `13a-step8-payout-details.png`. "Where should we send your earnings?", "Rent Your Ride pays hosts through Stripe. By law, Stripe needs to confirm who you are before it can send money.", "Secured by Stripe". **Account type** Individual / Business. **About you**: legal first and last name ("exactly as on your ID"), date of birth, email, phone. **Home address**: street, apartment (optional), city, province (picker), postal code. **Your hosting**: Industry "Car rental (peer to peer)" and What you do "Renting my vehicle to guests on Rent Your Ride" (both locked, prefilled). "Stripe may also ask for your Social Insurance Number or a photo of your ID later." Continue to bank details · "I'll do this later" (goes to Preview; the listing can be published but payouts wait).
- Business: adds legal business name, business number (BN), business address if different, and the same person fields as the representative.

**13b Bank account** `13b-step8-bank-account.png`. The cheque diagram (Transit · Institution · Account), Transit number (5 digits), Institution number (3), Account number (7–12) + Confirm (tick when they match), Account holder, Currency CAD (locked). Checkbox "I agree to the Stripe Connected Account Agreement and confirm these details are correct." (link to `https://stripe.com/connect-account/legal`). "Your bank details go straight to Stripe. Rent Your Ride only sees the last four digits." **Save and finish**. US hosts: routing number (9) instead of transit / institution, USD.

**13c Payouts are set up** `13c-payouts-ready.png` — payouts-ready scene, "Earnings go to your bank ending 4567 the day after each trip ends. Stripe usually takes 2 business days to deliver them.", chips "Verified by Stripe", "TD · ending 4567", **Preview your listing**.

**13d Stripe needs one more thing** `13d-stripe-needs-more.png` — from the Your rides banner, the payout push and Payouts. Checklist from Stripe's `requirements`: Photo of your ID (Needed), Bank account (Done), Personal details (Done); Front / Back upload tiles (camera or files, uploaded with Stripe `files` purpose `identity_document`); "Your $160.50 is safe and waiting…"; "Due by Dec 16 · after that, payouts pause until it's done." (from `requirements.current_deadline`). Other requirements (SIN, address proof) use the same screen with their own rows.

## 14. Preview, publish, live

**14a Preview your listing** `14a-preview-listing.png`. The guest listing page (Section 2 `VehicleDetailScreen` layout) with the host's real draft data, a yellow **Preview · what guests see** pill at the top, and an **Edit** link on each part (photos → step 2, features / about → step 3, extras → step 5, pickup hours → step 6). Bottom: price + **Publish**. Also opened from Manage a ride.

**14b Verify** `14b-verify.png` — unchanged from the existing host verify step (licence / phone checks before publishing). Close goes back to Preview.

**14c You're live!** `14c-listing-live.png` — listing-live scene, "Your Escape is now showing to guests in Winnipeg…", chips (Instant book on · Smart pricing on · Payouts ready, each only when true), Share your listing (existing `ShareLinkModal`), Go to your rides.

## 15. Manage a ride

`15-manage-ride.png` (+ `-snoozed`). Replaces `EditYourRideScreen`. Photo header with back and share, ride name, **Listed / Snoozed** switch card ("Guests can find and book it" / "Hidden from search. Existing trips stay booked." — Snooze asks until when), stats (Views this week · Days booked this month · ★ rating), **Preview your listing** (tinted), then grouped rows — Listing: Photos and video · Ride details · Description and features · Check-in and check-out instructions. Booking: Price · Extras and delivery · Hours and availability · How guests book · Calendar. Each row opens its step in edit mode (same screen, header "Edit · Price" with Save instead of the 8-step header). **Remove this listing** (red, confirm sheet; blocked while there are upcoming trips).

## 16. Animated scenes

Build them like Section 2–3 (`components/illustrations/*Art.js`, react-native-svg + Reanimated), using `illustrations/*.html` and the timings in `p4_art.py` `S4_CSS`. Same stage: mint glow, slow dotted orbit, twinkling sparkles. **Reduce Motion shows the finished frame and no confetti.** Play once when the screen first appears unless it says loop.

| Scene | Screen | Plays |
|---|---|---|
| Earn estimate — calendar days fill, coins hop along an arc into the wallet, amount chip pops, car drives on the road | 5 | 6 s loop; the chip text is live |
| VIN scan — beam sweeps the VIN plate, digits light up, found car card + tick pop | 6a | 5 s loop |
| Smart price — agency bars grow, your teal bar grows last and breathes, dashed line, "Guests save" chip | 9a, 9b | once, then breathe |
| Request accepted — days pop on the calendar, keys fly to the guest, check, confetti | 2b | once |
| Request declined — days fade to grey, dark ✕ badge | 2d | once |
| Payouts ready — coins hop into the bank, bank bumps, check badge | 13c | coins loop, check once |
| Listing live — map pops, pin drops with a ripple, listing card slides up, Live pill with a blinking dot, confetti once | 14c | once, then the dot blinks |
| Extension approved (Section 3) | 3b | once |
| Review sent (Section 3) | 4b | once, then heart beat |

Numbers on the scenes (days, amounts, ride name, price) come from real data, not the sample values.

---

## Backend changes

1. **Listing fields.** Add to `ListingEntity` (migration, nullable / defaults so old listings keep working) and the host DTOs:
   - `smartPricing: { enabled: boolean, belowPct: 5|10|15, minDaily: number, maxDaily: number }` (default enabled for new listings, 10%, min = 0.75 × suggested, max = 1.5 × suggested).
   - `hours: { mode: '24h'|'same'|'byDay', pickup?: {from,until}, return?: {from,until}, byDay?: { mon: {from,until}|null, … } }` (default `24h`; times as `HH:mm` in the listing's time zone).
   - `noticeMinutes` (0 = right away; default 30), `turnoverMinutes` (0 / 60 / 120 / 180 / `next_day` stored as −1; default 120), `minTripDays` (1), `maxTripDays` (30).
   - `kmOverageFee` (decimal, default 0.25) if it isn't already a column — check `extras` / `dailyKm` first.
   - `deliveryRadiusKm` (default 15). `extras` stays jsonb but always has `{ prepaidFuel: {enabled, price}, unlimitedKm: {enabled, price}, prepaidCleaning: {enabled, price} }`; delivery stays `deliveryPrice` + a new `deliveryEnabled`.
   - `checkInInstructions`, `checkOutInstructions` (text, shown to the guest only after accept / on the trip).
   - `photos: [{ uri, slot?: 'front'|'back'|'driver_side'|'passenger_side'|'front_interior'|'back_interior', order }]` (first = cover) and `video: { uri, durationSec, muted: true } | null`.
   - `transmission`, `fuelType`, `colour`, `odometerRange`, `salvageConfirmed` if they live only in `vehicleData` today — keep where they are if the app already reads them.
   - `snoozedUntil` (date, null = listed) next to `active` / `published`.
   - `draftStep` (1–8) for "5 of 8 steps done · Continue".
2. **Smart pricing.**
   - `GET /listings/smart-price/suggest?city=&vehicleType=&year=` → `{ suggestedDaily, rangeLow, rangeHigh, agencyLowest, rydComparable: {low, high} }` (used on landing, step 4, 9b).
   - A daily job (early morning, listing time zone) sets each smart-priced listing's price for the next 60 days: `price = min(maxDaily, max(minDaily, agencyLowest(date) × (1 − belowPct/100) × demandFactor(date)))`, rounded to the dollar. Weekly / monthly discounts are set so a 7- / 28-day trip is under the agencies' weekly / monthly rates by the same %. Store per-day prices (`listing_daily_prices` table or jsonb) and use them in checkout pricing, extensions and the calendar.
   - **Data source:** a rental-rate data provider for the big agencies by city, vehicle class and date (not scraping). Until it's chosen, `agencyLowest` falls back to the median of comparable Rent Your Ride listings (same city, vehicle type, ±3 model years) × 1.15. Put the provider behind one interface (`RateSource`) so it can be swapped. Never return agency names to the app.
3. **Hours, notice, turnover, trip length — availability rules.** One function used by search, checkout, extensions and the calendar:
   - Pickup and return times must be inside the listing's hours (24h = always).
   - Earliest start = now + `noticeMinutes`, rounded up to the next 15 minutes (0 = as soon as checkout finishes).
   - A pickup on a day another trip returns is allowed when pickup ≥ that return + `turnoverMinutes`; `next_day` = not that day. The same buffer applies before the next trip's pickup when a trip is booked or extended.
   - Trip length between `minTripDays` and `maxTripDays`, extensions included.
   - Host-blocked days and booked trips (with their buffers) are unavailable.
   Tests: 24h vs set hours vs by day (closed Sunday), right away / 30 min notice across midnight and DST, turnover 0 / 2 h / next day, an extension that would hit the next trip's buffer.
4. **Request expiry.** A request (approve mode) expires at the earlier of 8 hours after it was sent or its pickup time. The countdown on 2a uses the same value (`replyDeadline` in the booking DTO).
5. **Decline reason.** `POST /bookings/:id/decline { reason: 'dates'|'repairs'|'not_comfortable'|'other' }`, stored for Rent Your Ride only (admin), never shown to the guest.
6. **Calendar.** `GET /host/listings/:id/calendar?month=2026-12` → days with `{ date, status: 'open'|'blocked'|'booked'|'past', price, trips: [{ bookingId, guestFirstName, start, end, role: 'pickup'|'return'|'middle' }] }`. `PUT /host/listings/:id/blocked-days { add: [dates], remove: [dates] }` (reject booked days). Keep writing the existing `availability` ranges so old builds still work, or migrate them to blocked days.
7. **Stripe Custom connected accounts.** Today `payouts.service.ts` creates an **Express** account and sends the host to Stripe-hosted onboarding. Change to a Custom account (Stripe's current API: `controller: { stripe_dashboard: { type: 'none' }, fees: { payer: 'application' }, losses: { payments: 'application' }, requirement_collection: 'application' }`, or `type: 'custom'`) with `capabilities.transfers`, `business_type` individual / company, `business_profile: { mcc: '7512', product_description: 'Renting my vehicle to guests on Rent Your Ride', url: <listing share URL> }`, `individual` (or `company` + representative person) from 13a, the bank as the `external_account` from 13b, and **`tos_acceptance: { date, ip, service_agreement: 'full' }`** recorded when the 13b checkbox is ticked. Add `businessType`, company fields and `tosAcceptedAt/ip` to `PayoutSetupDto`. Remove the hosted onboarding redirect.
   - `GET /payouts/requirements` → `{ currentlyDue: [...], pastDue: [...], deadline, disabledReason }` mapped to the 13d rows. `POST /payouts/documents` uploads ID front / back to Stripe (`purpose: identity_document`) and attaches them to the person. Listen to `account.updated` to refresh the banner and send a push when something is due.
   - Existing Express accounts keep working; only new hosts (or a host who re-enters details) get Custom. (Alternative if Custom is too much work: Stripe's embedded onboarding components — note it in BUILD-NOTES, don't build both.)
8. **Listing video.** Upload like photos; strip audio server-side (ffmpeg `-an`) or keep the file and always serve `muted: true`. Max 30 s, max ~50 MB.
9. **Preview.** `GET /host/listings/:id/preview` returns the same shape as the public listing DTO for an unpublished draft (host only).

Deploy to bedev only. Tests for the availability rules (3), smart price clamping (2) and the Stripe account payload (7, mocked).

## Decisions (made, don't reopen)

- Smart pricing on by default; host picks 5 / 10 / 15% below; min / max always win; weekly and monthly discounts follow it. No company names in the app.
- Delivery is one price that covers drop-off at the start and pickup at the end.
- Every extra has a host-set price and is paid to the host in full. The prepaid-fuel price is also the fuel after-trip charge rate (¼ tank = price ÷ 4).
- Default hours: Open 24 hours. Default notice: 30 min, with Right away allowed. Default time between trips: 2 hours. Same-day turnovers allowed.
- Six guided photos (front, back, driver side, passenger side, front interior, back interior), unlimited extras from the camera roll, one muted video up to 30 s.
- Check-in / check-out instructions are shown to guests only after accept.
- Payouts use a Stripe Custom connected account with our own form; the host accepts the Stripe Connected Account Agreement in-app.
- Instant book = the host agrees to the rental agreement for each instant booking.

## Not in this section

Profile, messages and account (Section 5). The website's hosting pages (later). Keep the old listing screens registered until 4-8 passes, then remove `ListRideLanding1–3`, `TellUsAboutYourRideScreen1`, `DescribeYourRideScreen`, `ShowOffYourRideScreen`, `PricingSetupScreen`, `PricingLandingScreen`, `ExtrasSetupScreen`, `ExtrasLandingScreen`, `AvailabilitySetupScreen`, `AvailabilityLandingScreen`, `GetPaidLandingScreen`, `GetPaidStep1–3Screen`, `ReadyToStartEarningScreen`, `EditYourRideScreen` from the navigator (keep the files in git history).

---

## Answers to the 4-0 review (Dec 2)

These override anything above that disagrees.

These are decisions. Where one disagrees with SPEC.md, this file wins. The same text is appended to SPEC.md under "Answers to the 4-0 review".

**Existing listings and old app builds**
1. **No new behaviour on existing listings until the host saves the new setting.** New columns are nullable. Null means "today's behaviour": no notice check, the whole return day blocked, no hours, trip length from `extras.shortestTrip` / `longestTrip`. The defaults (24 h, 30 min notice, 2 h between trips, smart pricing on) apply only to listings created with the new flow. They also apply when a host saves step 6 / step 4 in Manage a ride.
2. **Keep writing every old key.** That covers `extras.fuel`, `extras.cleaning`, `extras.unlimitedKm`, `extras.advanceNotice`, `extras.shortestTrip`, `extras.longestTrip`, `extras.kmOverageFee`, `delivery_price`, `availability` and `vehicleData`. Add the new `{ enabled, price }` objects beside them. The public DTO allowlist and old builds keep working.
3. **`kmOverageFee` stays in `extras.kmOverageFee`.** Don't add a column.
4. **Delivery.** Keep `delivery_price`. `deliveryEnabled` null = on when the price is above 0.
5. **Vehicle details stay in `vehicleData`.**
6. **Snooze** = `active: false` + `snoozedUntil`. Un-snooze = clear the date + `active: true`. A daily job un-snoozes listings whose date has passed.
7. **Photos.** Add optional `slot` and `order`. The new host order (front, back, driver side, passenger side, front interior, back interior) is for the host listing flow only. Guest and host check-in / return steps in `PhotoShootScreen` stay as they are. Published listings aren't forced to have six slotted photos. Manage a ride shows the guided slots and fills the ones it can.
8. **Your rides stats** come from completed bookings, not `host_trips` / `host_rating`.

**Availability**
9. **Put the one rules function in `apps/api/src/bookings/listing-availability.ts`.** `getBlockedRanges`, checkout, `extensionBounds` and the calendar endpoint all call it. For a listing without the new settings it returns today's whole-day result.
10. **Order matters.** Checkout and extensions must use the new function, and pass the turnover tests, before the calendar shows split days. The calendar shows a split day only for listings with `turnoverMinutes` set. Otherwise it shows the whole return day as booked.
11. **Monthly discount starts at 30 days**, as in `extension-quote.ts`. Build "Monthly · 30+ days" everywhere. The PNGs and screens say 28; build 30. Weekly stays 7+.

**Requests**
12. **Reply deadline.** Store `replyDeadline` on the booking when the request is created: the earlier of created + 8 h and the pickup time. Add a job (every 5 min) that moves `pending_host` past its deadline to the existing expired / cancelled-by-timeout status, releases the guest's authorisation and notifies both. The 2a countdown reads `replyDeadline`. `host-reply-time.ts` stays the public "usually replies in" median. The SPEC's reference to it was wrong.
13. **Decline reason.** Add an optional body `{ reason }` to `POST /bookings/:id/decline`, store `declineReason`, return it only in admin DTOs.
14. **Instant book agreement.** When the host turns instant book on (step 7 or Manage a ride), store `instantBookTermsAcceptedAt` (+ terms version) on the listing. Each instant booking copies it into `hostTermsAcceptedAt` at booking time. Turning instant book off clears it. Turning it on again re-records it.

**Pushes and links**
15. **New push targets in `utils/bookingPushRoute.js`:**
    - host booking request → 2a
    - host extension request → 3a
    - request expired → Trips · Host
    - payout requirement due → 13d
    - listing auto-un-snoozed → Manage a ride

    Other host booking pushes still open `HostBookingDetailsScreen`.

**Smart pricing**
16. **`demandFactor`:**
    - 1.00 on weekdays
    - 1.08 on Fri / Sat / Sun pickups
    - 1.12 on Canadian statutory holidays and the weekend around them (federal + the listing's province)

    Then clamp to min / max. Keep it in one function so it can be tuned later.
17. **"Views this week" counter.** Add a small counter table `listing_views (listing_id, day, count)`, incremented on the public listing detail endpoint (skip the host's own views). Manage a ride sums the last 7 days.

**Stripe**
18. **Existing Express hosts stay on Express. No second account.**
    - They don't see 13a / 13b again.
    - When their account has requirements, 13d shows the rows, and the button opens a Stripe account update link (hosted). We can't collect for Express.
    - Only hosts with no `stripeConnectAccountId` get a Custom account through 13a–13b.
    - Remove the SPEC line about re-entering details to switch.
19. **`tos_acceptance.ip`** comes from the request IP on the server when 13b is submitted, with `date` = now and the checkbox required. Store `stripeTosAcceptedAt` and `stripeTosIp` on the user.
20. **`business_profile`.** MCC `7512` + `product_description` "Renting my vehicle to guests on Rent Your Ride". No `url` (the product description covers it, and drafts have no share URL).
21. **SIN and other requirements** are collected on 13d, rendered from `requirements.currently_due` / `past_due`:
    - SIN: masked field, sent straight to Stripe, never stored
    - ID front / back, and proof of address: file uploads
    - anything else: generic row and field, or the fallback below

    If a requirement has no UI yet, show "Stripe needs more information" with a support link and log it.
22. **Business accounts.** Add a "Your role" block on 13a for Business:
    - title
    - "I own 25% or more" toggle + ownership %
    - "I'm a director / executive" toggles

    Set `relationship` on the representative person. Mark `owners_provided` / `directors_provided` / `executives_provided` when the host confirms there are no others. Any further people Stripe asks for go through 13d.
23. **Payouts pause.** Rent Your Ride carries fees and losses on Custom accounts (Michael's decision to go Custom stands). Payouts pause while anything is past due; the Your rides banner and 13d say so.

**Video, reorder, preview**
24. **Video.** Play with `muted: true` and no unmute control, and store `muted: true`. Skip server-side ffmpeg for now.
25. **Drag to reorder.** Try a Reanimated + Gesture Handler long-press drag first. Only add `react-native-draggable-flatlist` (and rebuild the dev client) if that doesn't work well. Note which in BUILD-NOTES.
26. **Preview** uses a host-only endpoint (`GET /host/listings/:id/preview`) that returns the public listing shape for drafts. Check-in / check-out instructions stay out of `toPublicListingDto` and the preview.
27. **Collect only what Stripe says is due now.**
    - 13a–13b ask for the minimum a Canadian individual needs for the `transfers` capability: name, date of birth, address, email, phone, bank and the agreement. That's the same as today's Get Paid form. Nothing more is collected up front.
    - Don't collect `eventually_due` items early. SIN, ID photos, proof of address and the like are asked for only when Stripe puts them in `currently_due` or `past_due` (incremental onboarding).
    - Request only `transfers` (no `card_payments`): Rent Your Ride charges the guest and transfers to the host.
    - In 4-6, prove it in Stripe test mode. Create a Custom account with only the 13a–13b fields, then log `requirements.currently_due` / `eventually_due` and `payouts_enabled` in BUILD-NOTES. Expected: `currently_due` is empty and payouts are enabled. If Stripe lists anything as currently due, tell me before adding fields.
28. **Stripe's two signup fields (from the answer-27 test, Dec 3).** Stripe still listed `business_profile.url` and `individual.relationship.title` as currently due. Fill both automatically. The host never sees them.
    - `business_profile.url`: use the host's public page on the website if one exists (their profile, or their listing's share URL once published). Otherwise use `https://rentyourride.ca`. Update it to the listing URL when the first listing goes live. Keep `product_description` too.
    - `individual.relationship.title`: "Owner" for individuals. For Business, use the title the host enters in "Your role".
    - Re-run the answer-27 test account with these two set and record the new `requirements` in BUILD-NOTES.md. Continue only if `currently_due` is empty and `payouts_enabled` is true (or only becomes false later through Stripe's normal thresholds).
