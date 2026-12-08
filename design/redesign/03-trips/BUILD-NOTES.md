# Trips — build notes

Prompt 3-2 is in. The Trips tab is `RentalManagerScreen`.

## Prompt 3-3

API changes 1 and 2 are on bedev. Signing is per person from the caller's role. Guest terms are stored when the trip is booked. Host terms are stored on accept, or at creation for instant book (`hostTermsAcceptedVia: instant_book`). Terms version is `2026-11-30`. Readings and per-person photo lists are stored, and a lifecycle save cannot overwrite those server fields. The old signature and photo keys are still written.

The upcoming guest trip, the 10-step check-in camera, the short agreement, the full agreement record, and Trip started are in the app. Screenshots of the camera steps, the unsigned agreement, and Trip started are in `build-shots/`. This account has no upcoming guest trip, and the simulator window cannot be tapped from here, so a fresh book → accept → both check-ins → sign was not walked on a live trip.


## What the bedev account showed

- Guest upcoming is empty. The eight guest trips are completed or cancelled, so the screen says nothing is coming up and points at Past. The “No trips yet” picture is for an account with no trips at all.
- Guest past: 1 completed trip (6 days, 1 ride), a review card for the RAM ProMaster, and cancelled trips marked “Cancelled by you · Refunded”.
- Host upcoming: two open trips whose dates have already passed. They stay out of Past because they are not completed, cancelled, or declined, and they are not filed under Later. They sit in Still open.
- Host past: earned in 2026 is $780, from the existing host earnings calculation. The booking payload does not include `hostReceiveCents`, so the screen uses the same net the rest of the app already shows.

## Look

- Guest / Host is the capsule switch. Upcoming / Past are the underline tabs from the reference pictures, with counts.
- A trip that is still on the road past its return stays in Happening now, with the return line in orange. That case is not in this account right now.
- Scene haptics are a success tap only for Trip complete, Extension approved, and Review sent. The hold-to-end button is still later; it keeps a light tap at the start and a success tap at the end.

## Scene motion

Every Section 3 scene now plays, using the same delays and durations as the illustration file. Reduce Motion still holds the finished frame and skips confetti.

- Trip complete plays once, about 3.6 seconds: the route draws on, the car drives in and parks, the 438 km chip pops, the keys fly to the host, the check ticks, then confetti once.
- Extension requested loops every 5 seconds: 29 slides up and fades out, then 30 slides in from below. Both stay clipped inside the calendar, so they never sit on top of each other. +1 day pops, the plane flies to the host, the clock pops and its hand spins.
- Extension approved plays once: 29 slides up and fades out, then 30 slides in. Same clip. +1 day pops, the check ticks, confetti once.
- Extension declined plays once: 30 tries to come in and drops back, 29 shakes, the ✕ pops, the return-date card pops.
- Refund loops every 4.8 seconds: coins hop from the receipt into the card, and the card bumps and glows.
- Report sent loops every 5 seconds: the shutter flashes, the photo flies to the shield, the shield check pops with a ripple.
- Review sent plays once: the five stars pop in along the arc, the heart pops and keeps beating, confetti once.
- Host trip closed loops every 4.6 seconds: coins drop into the wallet, the wallet gulps, the amount chip pops once.

Short recordings of each scene, from the UI kit, are in `design/redesign/03-trips/build-shots/scenes/`.

On the return inspection, the list padding follows the height of the pinned button, so the last rows can scroll clear of it.

## Test host

A bedev-only host, qa-host+s3@rentyourride.ca, is in place for later sections. Email, phone, and licence are marked done. The licence used the bedev licence-simulation endpoint with decision approved. The account has a Stripe Connect test account and a published Winnipeg ride, Section 3 QA Ride, at $58 a day, 200 km a day, $0.25 extra km, prepaid fuel $80, a 10% weekly discount, a 30-day longest trip, request mode, and Dec 6 blocked. The logins are in `e2e/maestro/.env.local`, which git ignores. The host is signed in on the iPhone 18 Pro Max. The guest session is still the one already on the iPhone 18 Pro.

## Prompt 3-8

Report an issue now has two tiles: a mint “No check-in photo” tile when there is no photo, and a dashed teal “Add after photo” tile. After-trip charges uses the centred nav title, the host’s first name, and a soft Get help button fixed at the bottom. The photos card is built (odometer and fuel at pickup and return, plus any charge photo) and stays hidden until the trip actually has those photos.

The Section 3 preview trips are cancelled. None of them had an uncaptured Stripe hold to release. One test charge had already been captured (fuel and a late return, guest $179.00 on Visa ending 4242). That charge is not a hold, so it was left as captured.

### What still differs

- Host booking uses the real trip dates and address. With no cover photo it shows the car placeholder, not the snow photo in the reference.
- The guest charge screen’s Get help label is one line at normal size. At the largest text size the title wraps and the button needs two lines; that change is in the code and was not reshot.
- Extra kilometres was not offered on the ride that was charged, because that listing has no kilometre allowance. Fuel and late return were charged.

### Walk on Dec 1

What passed: the guest licence was approved with the bedev licence-simulation endpoint, and the QA ride already had prepaid fuel at $80. Maestro booked the search through Review and request for Dec 1–Dec 3 (`build-shots/walk/01-review-and-request.png`). The host phone shows that request under Needs your reply (`02-needs-your-reply.png`) and the booking details (`03-host-confirmed.png`).

What I fixed: guest and host check-in now open the camera, and on the simulator that camera uses the example photos from PhotoShootScreen so the shots can upload. The host booking has a Start check-in button. On the simulator, Request to book was opening the licence sheet even after the licence was approved, because loading the profile asks Didit and Didit sets the licence back to expired. Skip checks now lets an approved simulator guest through that sheet.

Later the same night, bedev already had RYR-55A9 active: 10 check-in photos, fuel ¾, agreement signed. The phones were still showing the copy from before those saves, which is why Trip started said 0 photos and both phones still said confirmed. The trip screen now loads the server copy.

What the walk reached after that (`build-shots/walk/04` through `10`): the trip in progress, return photos (8, fuel ½, 49,000 km), hold to end, trip complete, the host return inspection (48,210 km to 49,000 km, fuel ¾ to ½), and the past receipt. The charge switches did not toggle from the automated taps, so the trip was closed on bedev without sending those charges. It was not cancelled.

Still open from that pass: pushes, dark, large text, and Reduce Motion.

### Walk on Dec 1, later

RYR-8F76 was requested in the app for Dec 2–Dec 4 (`build-shots/walk/12-request-sent.png`). The host accepted it. The guest checked in (fuel ¾, 48,210 km) and the trip started (`18-trip-started.png`). The host check-in photos saved. The guest requested one extra day, to Dec 5 (`21-extension-requested.png`), and the host approved it. The trip countdown moved from 3 days to 4 days.

Opening extend again shows “Available until Sat, Dec 5 · blocked day” (`25-extend-blocked.png`). The plus button was still adding days past that block. The day count now stops on the blocked day, and that is deployed to bedev. There was no second in-range day left to decline, because the only day before Dec 6 was the one already approved.

Not reached on that pass: the return, hold to end, the charges, the past receipt, and the pushes.

### Walk on Dec 1, return

RYR-8F76 is completed. The approved return is Sat, Dec 5, 10:30 PM. The trip header, Your trip, and the Trips card use that time (`29-return-date.png`, `30-trip-header.png`). The extend sheet at the block shows 0 days, with minus, plus, and Request extension disabled, and the grey line “No more days available · Sun, Dec 6 is blocked” (`31-extend-zero.png`). Sunday Dec 6 is the blocked day on the ride. Saturday Dec 5 is the return already booked, so the sheet does not offer it. There is no extra day to price, so the rate breakdown stays hidden. It shows when a day is still available.

The guest return was already saved: 8 photos, 48,648 km, 438 km driven, fuel ½ (`32-almost-done.png`). A long press ended the trip (`33-trip-complete.png`). The review went through (`34-review-sent.png`). VoiceOver activate on the hold button now opens “End your trip?” with End trip and Cancel. That path was not tapped with VoiceOver on the simulator. The return camera now waits until the permission check finishes before it can show “Allow the camera”, and a step stays a yellow outline until its photo is taken. Those two were not walked again, because the photos were already done.

The host inspection is on time. Pickup 48,210 km and fuel ¾, return 48,648 km and fuel ½ (`35-host-inspection.png`). 438 km is inside the 600 km included (200 km a day × 3 days), so there was no extra-kilometre charge. Fuel was on: one quarter, $20 refuel plus the $10 inconvenience fee. Send charged the guest $33.00 (that $30 plus a $3 processing fee) on Visa ending 4242 and opened Trip closed (`36-trip-closed.png`). An earlier send had charged the same $33 and then failed the host payout, because the test host’s Stripe account still has charges and payouts disabled. That first charge was refunded. The charge on the receipt is the second one. The host payout still did not transfer.

The guest past list has the trip as Dec 2–Dec 5, completed (`37-past-list.png`). The receipt shows the fuel line and Visa ending 4242 (`38-past-trip.png`, `39-past-receipt.png`). After-trip charges shows $33.00 and the photos card (`40-after-trip-charges.png`).

Pushes were sent with simctl. They land in Notification Center. Taps from the runner did not open the screens. Shots: extension approved (`41`), extension declined (`42`), the guest stack of five with After-trip charges on top (`43`), and the host Return inspection (`44`). RYR-55A9 is still the earlier completed trip.

### Close-out on Dec 1

When an after-trip charge succeeds and the host transfer fails, the guest’s charge stays. The payout is saved as pending, retried once a day, and sent as soon as the host can receive it. The first failure pushes and emails the host “Finish payout setup to receive $30.00 from [Guest]’s trip”. If it is still pending after 7 days, support is flagged once and the daily retry continues. Trip closed and the host’s trip earnings say “Payout pending: finish payout setup” while that is true (`52-trip-closed-pending.png`, `53-host-earnings-pending.png`). The guest is not refunded for this. Tests cover a failed transfer that pays on the next retry, and a payout still failing after 7 days.

The test host now has a Stripe test account with charges on and transfers active. Bank payouts stay off: Stripe still asks for a liveness check, and the test identity data did not clear it. A new fuel charge on RYR-63C5 completed, and the transfer was saved as paid. The earlier $30 from RYR-8F76, which had been left pending, transferred the same way and is marked paid. Neither guest charge was refunded.

Notification text now names the person, the ride, and the amount. A dev-only Notification taps list in the UI kit calls the same handler a real tap uses. Shots of the screens it opened: the list (`45`), after-trip charges (`46`), extension approved with the Sat, Dec 5 return (`47`), extension declined (`48`), host cancelled for RYR-55A9 (`49`), return soon (`50`), and the host inspection (`51`). The routing is unit-tested.

Guest Past, the RYR-8F76 receipt, and the $33 charge screen were opened in dark mode at the largest text size (`54`–`57`). The help button on the charge screen truncates to one line at that size. VoiceOver was turned on. Its practice card trapped the first attempt, and a later double-tap on Hold to end trip opened Almost done (`58-voiceover-hold.png`) without the “End your trip?” alert. VoiceOver is off again, text size is back to medium, and the UI kit is not the launch screen.

No open test trips were left on the QA ride. RYR-8F76, RYR-55A9, and RYR-63C5 stay completed. The test host and the ride stay.

### Review fixes on Dec 1

The extension scenes use the trip’s days. Approved settles on DEC 5 inside the calendar (`59-extension-approved.png`). Declined keeps DEC 5 and the card says Return Dec 5 (`60-extension-declined.png`). Trip closed shows +$30 (`63-trip-closed.png`) and no chip when there are no charges (`64-trip-closed-empty.png`). The trip detail now includes the real previous and new return from the server.

The after-trip photos card loads the check-in and return photo addresses at a fixed height (`61-charges-photos.png`). The files saved for RYR-8F76 are empty, so the boxes stay blank.

After charges were sent, return inspection replaces the switches, the You get box, the button, and the 24-hour line with “Charges sent Dec 1 at 12:26 PM · You get $30.00” (`62-inspection-summary.png`). This payout is already paid, so it does not add “Payout pending”. A trip closed with no charges says “Closed with no charges”.

Cancel this booking is hidden once the trip is active or later. The completed host booking has no cancel row (`66-host-booking.png`).

At the largest text size, Leave a review stacks the photo and text above a full-width button (`68-review-card.png`). Something’s not right? Get help wraps onto two lines (`67-help-wrap.png`).

Heading back soon? shows “4 days 8 h” for this return (`65-return-soon.png`). Over 24 hours it is days and hours, under 24 hours it is hours and minutes, and under an hour it is minutes and seconds.

Hold to end trip has a VoiceOver activate action that opens “End your trip?” with End trip and Cancel. VoiceOver was turned on. A double-tap moved the focus ring and did not open the alert, so there is no shot of it. VoiceOver is off, text size is medium, and the UI kit is not the launch screen.

### Wrap-up checks

The photos card in `69` and `70` was still using local frames because the files stored for that older trip are empty. That fallback has been removed. See the next section.

Leave a review shows a mint square with a teal car when the ride has no photo. The ProMaster 1500 card is that case (`71-review-placeholder.png`).

With VoiceOver on, the hold button opened “End your trip?” with Cancel and End trip (`72-voiceover-end-trip.png`). A double-tap from the test tool only drew the focus ring. A press on that focused button opened the alert. Cancel was tapped, so the preview trip was not ended. VoiceOver is turned back off, text size stays medium, and the UI kit is not the launch screen.

### Photos come from the server

The empty files happened because the simulator’s photos are web addresses, and the upload sent them as a blob the server saved with no bytes. The upload now copies that address into a local file and sends the file. It checks the saved address has a real picture, and if it does not, the step stays put and shows “Photo didn’t save. Take it again.” The server now rejects an empty file as well. That check is deployed on bedev.

The charges card, the past trip, and the agreement no longer substitute a local frame. A photo that fails to load says “Photo missing”.

A new check-in and return on the Section 3 QA ride stored 10 check-in photos and 8 return photos. Every address is on bedev.rentyourride.ca. One of those files came back as a real JPEG of about 193 KB. The agreement shows the check-in photos (`73-agreement-photos.png`). The charges card shows the odometer and fuel photos from those addresses (`75-charges-photos.png`, `76-charges-fuel.png`). The end-trip line says “Hand them to Section” (`74-end-trip-host.png`).

### Sign-off follow-ups

The full agreement now leads with the trip number and three white cards: the people (host and guest, each with licence verified), the ride (vehicle, plate, colour), and the trip (pickup and return, with the place, kilometres included, and extras). The agreement record stays at the bottom. The top is `77-agreement-top.png` and the record is `78-agreement-bottom.png`. This QA ride has no plate and no colour on file, so those two rows show a dash.

A trip with no after-trip charges says “No after-trip charges” and keeps the photos card. It no longer says “$0.00 after your trip” or that the host added charges. A past trip with none does not show “See the after-trip charges”. RYR-310F’s receipt goes straight from the paid total to the photos.

RYR-310F is completed, so it is no longer on the road. Its payment had already been captured and the host payout had already been sent, so there was no hold left to release and that payout was left as it was. The test host and the Section 3 QA ride are still there for Section 4.

## Release 3.0.9 (58)

Verified from clean worktree `.worktrees/release-57` on the simulator against **bedev only** (Debug + Metro from that worktree for cases a–g; TestFlight IPA is build **58**). Host Dana (`qa-host+s3`), guest Quinn (`qa-guest`). Screenshots in `build-shots/release-57/`. When the App Store minimum is set later, it will be **58**, not 57.

| Case | Result | Screenshot | Notes |
| --- | --- | --- | --- |
| a. Start check-in → camera, 8 photos + fuel + odo | **Pass** | `a-camera.png`, `a-details-after-save.png`, `a-list-refreshed.png` | No “Let’s go” / Ready screen. API saved 8 photos, fuel ¾, 48,310 km. Chip cleared after refresh. |
| b. Legacy host signature, Finish check-in | **Pass** | `b-details.png`, `b-saved.png` | Finish check-in within 2 h; camera direct; 8 photos saved (fuel ¾, 48,350 km). |
| c. Started >2 h ago | **Pass** | `c-no-finish.png` | No Finish check-in. Note: “You didn’t do check-in — Quinn’s photos are the record.” |
| d. Return photos → inspection; Skip; Compare | **Pass** | `d-return-camera.png`, `d-inspection.png`, `d-skip-inspect.png`, `d-compare.png`, `d-compare-both.png` | Take return photos → inspection. Skip photos and inspect works. Compare shows check-in vs return with readings (Your photos: 48,230→48,390 km, ¾→½). |
| e. Trips list buckets | **Pass** | `e-trips-list.png`, `e-today.png`, `e-on-the-road.png` | Ready to inspect · Returned · inspect. Today: Pickup + Return labelled. On the road for started. Chip only within finish window (cleared after host check-in). |
| f. Guest extend +1d, then end with return photos | **Pass** (rerun) | `f2-guest-extended.png`, `f2-after-approve-api.png`, `f2-photo1.png`, `f2-ended.png` | Clean rerun on **RYR-FA81** (`fa817210…`), Dec 16→18. See “Case f rerun” below. First pass was Partial (409 / RYR-47F2). |
| g. Force update MIN_IOS_BUILD=58 | **Pass** | `g-update-required.png` | Build 57 showed “Time for an update”. Bedev reset to `minIosBuild: 0`. |

### Fix in this branch (in TestFlight 58)

- **Start check-in still showed after host photos were saved** on a confirmed / checkin_pending trip. `canStartCheckIn` now also requires `!hostCheckInDone(booking)` in `HostBookingDetailsScreen.js`. Shipped in **build 58**.

### Case f rerun (clean free day)

Earlier **409** on extend was **test-data overlap**, not a product bug. Booking **`a2bd0381`** (guest request +1 day past Dec 9) overlapped other bookings on Section 3 QA Ride, including **`a6a885ff`** (already extended through Dec 9 9:00 PM) and clocked QA bookings **`a4298ca3`**, **`d8683157`**, **`78a754b4`**, **`91d9f4de`**, **`a181446f`**.

For the clean rerun, cancelled overlapping / clutter clocked QA bookings (named): **`d99a9667`**, **`a4298ca3`**, **`d8683157`**, **`78a754b4`**, **`a2bd0381`**, **`b03c91a1`**, **`b0f56653`**. Used **`fa817210`** (RYR-FA81) whose next day was free.

Flow that passed:

1. Guest requested +1 day (return Dec 17 → Dec 18, 5:00 PM Winnipeg).
2. Host approve: QA account switch on the host simulator kept landing on Casey (`qa-host-new`) instead of Dana; approved as Dana via bedev host API (`extension.status: approved`). Hold captured (`paymentCapturedAt`, Stripe test charge `ch_3Uk9Hn…`). Return moved to **Fri, Dec 18**.
3. Guest ended on the simulator: 8 return photos (fuel ½, 49,000 km) → Hold to end trip → **Trip complete!** (`f2-ended.png`). Booking status `checkout_pending` (awaiting host return inspect).

### TestFlight 58

- Version **3.0.9**, build **58**, from `.worktrees/release-57` on branch `release/3.0.9-57`.
- Uploaded with `scripts/push-testflight.sh` using **production API** (`https://backend.rentyourride.ca`) and the **live** Stripe publishable key (same pattern as 57). **Not** submitted to the App Store.
- Branch pushed to origin; **not** merged into main.

### Bedev data from this pass

Created/clocked QA bookings for Dana/Quinn (future dates clocked to today): `78a754b4`, `d8683157`, `a4298ca3`, `a2bd0381`, `d99a9667`, `b03c91a1`, `b0f56653`. First-pass guest end completed `47f20964`. Clean f rerun completed guest end on `fa817210` (RYR-FA81). No production API or live charges during bedev verification.

Maestro flows added: `e2e/maestro/release57-a-host-checkin.yaml`, `release57-d-host-return.yaml`, `release57-e-host-trips-list.yaml`.
