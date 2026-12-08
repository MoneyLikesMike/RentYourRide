# W5 · Hosting (website, Stage 2)

Branch `web-redesign` (now = what's live, plus W6). Build and deploy to **fedev only**. Production only on Michael's go, server first, the same way Stage 1 and W6 went live.

**Why it matters:** hosts on the website still use the old listing, rides and payout screens. **Payout setup on the website is broken today:** the old form never sends `tosAccepted`, so a web-only host can't finish (PARITY live bug). W5 fixes that.

**Product rules come from the app's `design/redesign/04-hosting/SPEC.md`.** Read all of it, and the **"Answers to the 4-0 review" win where they disagree**. The parts that apply:
- section 1: Your rides
- sections 5–15: the landing (already built at `/host` in Marketing), the 8 steps, preview, verify, live, Manage a ride
- section 16: the scenes
- Backend changes 1–9
- the Decisions

Payouts come from `W5-hosting/PAYOUTS.md` (the payouts rules and screens) and the app's payouts screens (PNGs 16a–16g). Automatic messages and saved replies come from the app's Section 5 (`05-account/reference-png/05g-automatic-messages.png`, `services/messagingApi.js` host-settings calls).

The app's backend work for all of this is already on bedev and production (Sections 4–5 signed off). The website calls the same endpoints, with the same bodies, in the same order. If something's missing, list it under "Backend changes" and stop to ask.

**Boards (`reference-html/`):**
- WebRides: Your rides
- WebHostHub: Manage a ride
- WebListWizard: the wizard layout, shown on step 4 · Price
- WebListSteps: every step inside the wizard layout
- WebListFinish: the smart-pricing explainer, verify before publish, preview, you're live, Stripe follow-ups
- WebHostCalendar
- WebAutoMessages
- WebPayoutsDash
- WebPayoutStates: payout detail, setup needed, returned, settings, tax number, change bank

Already built in earlier sections, so link to them and don't rebuild:
- WebHostLanding (`/host`, Marketing)
- WebTripsHost / WebHostRequest / WebHostTrip / WebHostReturn / WebHostTripStates (W3)

Phones (< 768) follow the app PNGs in `04-hosting/reference-png/` (01, 06a–16g).

**Rules to apply over the boards:**
- Monthly discount is **30+ days**, not 28 (app answers, item 11).
- Default time between trips is **2 hours** (the calendar board's "1 hour" is sample data).
- **Never name a rental company.** Use "the big rental agencies" / "Agency A / B / C".
- Guests and hosts wording; "Licence"; CAD with cents.

Use the W1–W6 components. Add the app's hosting building blocks as web components once: `HostStepHeader` (here, the wizard's step rail), `SwitchRow`, `MoneyField`, `ChoiceChips`, `ExplainBox`, `EarnLine`, `MonthCalendar`.

## 0. Hosting layout and URLs

**Hosting side list** (desktop, left; on phones these are the Your rides page's links):
1. Your rides
2. Requests and trips (→ `/profile/trips?role=host`, built in W3)
3. Calendar
4. Payouts
5. Automatic messages

| Page | New URL | Old URLs to redirect |
|---|---|---|
| Your rides | `/hosting` | `/profile/your-rides` |
| Manage a ride | `/hosting/rides/:listingId` | `/profile/edit-ride/:listingId` |
| Edit one step | `/hosting/rides/:listingId/edit/:step` | |
| List your ride (wizard) | `/list-your-ride` and `/list-your-ride/:listingId/:step` (drafts) | `/profile/list-your-ride` (and keep `/host` as the landing) |
| Preview | `/hosting/rides/:listingId/preview` | |
| Calendar | `/hosting/calendar` (`?ride=`) | |
| Payouts | `/hosting/payouts` | `/profile/trips/payouts` (keep `?empty=1` working) |
| Payout detail | `/hosting/payouts/:payoutId` | |
| Payout settings / tax / bank | `/hosting/payouts/settings`, `/tax`, `/bank` | |
| Stripe needs more | `/hosting/payouts/setup` | |
| Automatic messages | `/hosting/messages` | |

- Update the header's "Host your ride" link: signed-out people and people with no listings go to `/host`; hosts go to `/hosting`.
- Update the Profile hub's Your rides and Payouts rows.
- Point the W4 "Manage" link for saved replies at `/hosting/messages`.
- List every email, SMS and push link the API sends for hosting (welcome "list your ride", licence approved, payout sent / failed / requirement due, listing un-snoozed, review result). Make each land on the right new page.

## 1. Your rides (WebRides; app 01)
- **Payout banner:** shown only when Stripe requirements are due or past due ("Finish payout setup · Stripe needs a photo of your ID before it can send $160.50", → `/hosting/payouts/setup`). Also a banner when a payout was returned.
- **Cards:** "Earned in [month]" (total, trips, rating → Payouts), "Requests to answer" (→ Requests and trips), "Upcoming trips".
- **Ride cards:** photo, name, price line ("Smart price · $54 – $66 a day" or "$58 a day"), and a status chip:
  - Listed (+ Instant book);
  - Snoozed until [date] ("Hidden from search · trips stay booked");
  - Draft with progress ("5 of 8 steps done · Continue", which opens the first unfinished step).
  - Clicking a card opens Manage a ride.
- **List another ride** → the wizard.
- Stats come from completed bookings (app answers, item 8).
- **Empty state** for someone with no rides: "List your first ride", → `/host`.

## 2. List your ride: the wizard (WebListWizard, WebListSteps; app 06–13)
**Layout (desktop):**
- Left: the step rail (8 steps, with done ticks and the current step highlighted), "Saved as you go", "Save and exit".
- Middle: the step.
- Right: a **live preview card** of the listing as it's being built (photo, name, type · transmission · seats, city, price).
- Back / Continue at the bottom.
- On phones: the app's pinned step header ("Step 4 of 8 · Price", 8 bars, Save and exit) and no preview column.

Every step saves the draft as you go (`PATCH /v1/host/listings/:id` and the other calls the app makes, the same keys). Write every old key too (app answers, item 2). Leaving and coming back resumes at the first unfinished step (`draftStep`).

1. **Your ride:**
   - VIN with **Look up** (the app's VIN decode). A Found card or the "already listed" error. "Where do I find my VIN?" explainer.
   - On phones, offer **Scan the VIN** with the browser's `BarcodeDetector` where it's supported (Chrome on Android). Elsewhere, typing only.
   - Then details: type tiles, transmission, fuel, colour, odometer range, licence plate ("Never shown to guests…"), the salvage checkbox, pickup address with map (approximate-area note).
2. **Photos and video:**
   - The **six guided slots in this order:** Front, Back, Driver side, Passenger side, Front interior, Back interior. Slot 1 is the Cover. Each shows its stencil.
   - Desktop: drag and drop files onto a slot, or click to pick. Phones: the camera (`capture`) or files.
   - Then **more photos** (any number, multi-select) and **one video** up to 30 s, always muted (no unmute control, stored `muted: true`).
   - **Drag to reorder;** the first is the cover.
   - Resize photos in the browser (2048 px long edge, JPEG 0.85). Upload as they're added, with progress and retry.
   - Continue needs the 6 guided photos.
3. **Describe it:**
   - Description (1,000 characters with a counter).
   - The 12 features (same keys as the app).
   - Check-in and check-out instructions ("Guests see these after you accept…").
4. **Price:**
   - **Smart pricing** switch (on by default for new listings): "Your price this week $54 – $66" from `GET /v1/listings/smart-price/suggest`, Never below / Never above, and How it works (→ the WebListFinish explainer as a dialog, with 5 / 10 / 15% below).
   - Off: Daily price, with the "Similar SUVs…" comparison line.
   - **Longer trips cost less:** weekly 7+ / monthly **30+** (read-only "Smart" when smart pricing is on).
   - **Kilometres:** per-day chips and the extra-km rate (`extras.kmOverageFee`).
   - **EarnLine:** "Guests see / You earn".
5. **Extras and delivery:**
   - Delivery (one price both ways, how far you'll go 5 / 10 / 15 / 25 km).
   - Prepaid fuel (its price is also the fuel charge rate), unlimited km, prepaid cleaning.
   - Each is a `SwitchRow` with a `MoneyField`. "Paid to you in full."
6. **Hours and availability:**
   - Pickup and return hours: Open 24 hours (default) / Set hours / By day.
   - Notice: Right away · 30 min (default) · 1 h · 3 h · 12 h · 1 day · 2 days.
   - Time between trips: None · 1 h · **2 h** (default) · 3 h · Next day.
   - Trip length: shortest and longest.
   - A small read-only calendar, with "Open calendar".
   - Same keys and null rules as the app (answers, items 1, 9, 10).
7. **How guests book:**
   - Instant book / Approve each request cards.
   - The agreement line changes with the choice. Turning instant book on records `instantBookTermsAcceptedAt` (answers, item 14).
8. **Get paid:** section 6.

**Preview** (WebListFinish, app 14a):
- The W2 listing page with the draft's data, a yellow "Preview · what guests see" pill, and an Edit link on each part. Uses `GET /v1/host/listings/:id/preview`.
- Check-in and check-out instructions never appear in the preview.
- Bottom: price + **Publish**.

**Verify before publish** (app 14b): the licence, phone and email checks. The licence goes through the W1 Didit flow ("On a computer you can finish on your phone"). The listing goes live once approved.

**You're live** (app 14c):
- The listing-live scene, "Your [ride] is now showing to guests in [city]".
- Chips: Instant book on · Smart pricing on · Payouts ready, each shown only when true.
- Share your listing (link + `navigator.share`) and Go to your rides.

## 3. Manage a ride (WebHostHub; app 15)
- Photo header, ride name.
- **Listed / Snoozed** switch. Snooze asks until when ("Hidden from search. Existing trips stay booked.").
- **Stats:** views this week, days booked this month, rating.
- **Preview your listing.**
- **Grouped rows**, each opening its step in **edit mode** (`/hosting/rides/:id/edit/:step`, same step UI, header "Edit · Price" with Save instead of the step rail):
  - Listing: Photos and video, Ride details, Description and features, Check-in and check-out instructions.
  - Booking: Price, Extras and delivery, Hours and availability, How guests book, Calendar.
- **Remove this listing:** red outline, with a confirm dialog. It's blocked while there are upcoming trips, and the dialog says so.

## 4. Calendar (WebHostCalendar; app 11b–11c)
- **Header:** ride switcher (chips or select), month with ‹ ›, Save state ("Saved").
- **`MonthCalendar` (7 columns):**
  - open days show the day's price (smart or daily);
  - blocked days are hatched, with the number struck through;
  - booked trips are a continuous bar with the guest's first name on the first day; back-to-back trips alternate teal / dark teal;
  - **same-day turnover** is a split day with the "2" badge, but only for listings with `turnoverMinutes` set (answers, item 10);
  - past days are faded;
  - Legend underneath.
- **Click** an open day to block it, and click again to unblock. **Drag across days** to block several (desktop). Saves immediately via `PUT /v1/host/listings/:id/blocked-days {add, remove}` (optimistic, reverted on error). Booked days can't be blocked.
- **Click a booked day:** the day panel (on phones, a sheet). For a turnover day it shows the timeline: return → time between trips → pickup, with the "If [guest] runs late" note and links to both trips.
- **Coming up:** the trips and blocked ranges.
- **"Away for a while?"** → Snooze on Manage a ride.
- **Data:** `GET /v1/host/listings/:id/calendar?month=`.

## 5. Payouts (WebPayoutsDash, WebPayoutStates; app 16a–16g; `PAYOUTS.md`)
- **Dashboard:**
  - **On the way to your bank:** amount, arrival date, bank last 4.
  - **Next payout**, and **Paid out in [year]**.
  - **Earnings by month** chart: after fees; each month counts trips that ended in it. Click a month for its total. The current month is "so far".
  - **Recent payouts:** status pills On the way / In your bank / Returned. Click one for its detail.
  - Timing line: "We send your earnings the day after each trip ends. Your bank usually shows them 2 business days later."
  - **Payout settings** button.
  - Use the app's `GET /v1/payouts/summary` fields; the old web ignored most of them.
- **Payout detail** (desktop: a side panel over the dashboard; phones: a page):
  - Amount and status.
  - Timeline: trips ended → sent → in your bank.
  - Each trip's breakdown: daily rate × days, −25% fee, extras and delivery in full, after-trip charges.
  - Payout total and the payout ID.
  - "Payout didn't arrive?" → Help.
  - **Download statement** only if the app or API provides one; otherwise hide it.
- **Setup needed:** "$450 waiting · Held safely…", the "Finish payout setup · 2 of 3 done" checklist, and the due-by line → section 6 (13d).
- **Returned payout:** the red banner with the bank's reason and **Update bank account** (→ change bank). The money shows as waiting; the row says Returned.
- **Payout settings:**
  - Bank account (verified · change).
  - **When we pay you:** the day after each trip, or weekly on Mondays.
  - Tax number (needed by Jan 31).
  - GST/HST number (optional).
  - Statements (yearly summary, monthly).
  - Your details.
  - Same calls as the app.
- **Tax number:** SIN or business number, what gets reported, who sees it, why we ask, optional GST/HST. Send it the way the app does (to Stripe if the app does). Show only the last 3 digits after saving. **Never** log it or keep it in the browser.
- **Change bank:** the step 8 bank form without the step header. Saves, then resends any returned payout (as the app does).
- **Empty state** (no Stripe account): "Set up payouts" → step 8.

## 6. Get paid: Stripe (app 13a–13d; answers, items 18–23, 27–28)
- **New hosts, with no `stripeConnectAccountId`, get the Custom-account form:**
  - **13a Your details:**
    - Account type: Individual / Business.
    - Legal name exactly as on ID, date of birth, email, phone, home address (province picker).
    - Industry and What you do: locked and prefilled.
    - Business adds the legal business name, BN, address and the "Your role" block.
    - Continue / "I'll do this later" (goes to Preview; payouts wait).
  - **13b Bank account:**
    - The cheque diagram; transit (5), institution (3), account (7–12) + confirm; account holder; CAD locked. US hosts: routing (9) and USD.
    - **Checkbox:** "I agree to the Stripe Connected Account Agreement and confirm these details are correct", with the link to `https://stripe.com/connect-account/legal`.
    - Submit sends **`tosAccepted: true`** and `businessType` exactly as the app does. **This is the live bug fix.**
  - **13c Payouts are set up:** the payouts-ready scene, the bank's last 4, Preview your listing.
- **Collect only what Stripe has due now** (answers, item 27). Don't ask for SIN or ID up front.
- **13d Stripe needs one more thing** (`/hosting/payouts/setup`):
  - Rows built from `GET /v1/payouts/requirements` (currently due / past due), and the due date.
  - **ID front and back:** upload from the computer or the phone camera → `POST /v1/payouts/documents`.
  - **SIN:** a masked field, sent straight through, never stored or logged by the website.
  - Unknown requirement: "Stripe needs more information", with a support link.
- **Existing Express hosts:** don't show 13a / 13b. 13d's button opens the Stripe account update link, as in the app (answers, item 18).
- **Bank and SIN fields:** `autocomplete="off"`, never in analytics, never in `localStorage`, and cleared on navigation.

## 7. Automatic messages and saved replies (WebAutoMessages; app 05g)
- **Sent for you:** the four automatic messages:
  - when a trip is booked;
  - the day before pickup;
  - before the return;
  - after the trip.

  Each has its timing, an on / off switch and editable text, with the fill-in tokens shown as highlighted chips ([guest], [car], [pickup time], [address], [check-in instructions], [return time]). Times are written in the listing's time zone.
- **Saved replies:** list, New reply, Edit, Delete.
- **Calls:**
  - automatic messages: `GET/PUT /v1/messaging/host-settings`;
  - saved replies: `POST/PATCH/DELETE /v1/messaging/host-settings/saved-replies`.
- "Use the reply button in a conversation to drop in a saved reply."

## 8. Scenes
Port the app's Section 4 scenes from `04-hosting/illustrations/` (`p4_art.py`): VIN scan, smart price, payouts ready, listing live. The earn scene is already on `/host`.
- `prefers-reduced-motion`: final frame, no confetti.
- Real numbers in the scenes.

## 9. Analytics

GA4, no personal data, and never any bank, SIN or ID values:
- `listing_started`
- `listing_step_completed` (step)
- `listing_photo_added` (slot or extra)
- `listing_published`
- `listing_snoozed`, `listing_unsnoozed`, `listing_removed`
- `smart_pricing_toggled` (on / off)
- `calendar_days_blocked` (count), `calendar_days_unblocked` (count)
- `payout_setup_started`, `payout_setup_completed`
- `payout_requirement_uploaded` (type)
- `payout_schedule_changed` (daily / weekly)
- `auto_message_toggled` (which)
- `saved_reply_created`

## Done when
- [ ] Every screen matches its board at 1440 and the app PNG at 390, in light and dark.
- [ ] Old hosting URLs redirect. Every hosting email / SMS / push link lands right.
- [ ] On fedev against bedev, as Dana (host) and a **new throwaway host account**:
  - [ ] Full new listing: VIN lookup (and the duplicate-VIN error), details, 6 guided photos + extras + a video, describe, smart price on and off, extras with prices, 24 h / set hours / by day, notice, turnover, trip length, instant book on and off.
  - [ ] Save and exit, then resume at the right step.
  - [ ] Preview shows no instructions. Verify, then publish, then You're live.
  - [ ] The listing shows in W2 search with the right price and rules.
  - [ ] Manage a ride: edit each step, snooze with a date, un-snooze, remove (blocked with an upcoming trip).
  - [ ] Calendar: block and unblock a day, drag-block a range, a booked bar, a turnover day (a listing with `turnoverMinutes`), the day panel. Changes show in W2 search and checkout.
  - [ ] Payout setup (Stripe test mode, new host): 13a → 13b with the agreement → 13c. The account is created with `tos_acceptance`, and `currently_due` is empty (log it).
  - [ ] An Express host sees the update link instead.
  - [ ] 13d with a test requirement (upload test ID images).
  - [ ] Payouts dashboard, payout detail, settings (daily ↔ weekly), tax number (test SIN, last 3 shown), change bank.
  - [ ] A returned payout state (Stripe test bank that fails, if possible; otherwise note it).
  - [ ] Automatic messages: edit and toggle. Saved reply: create, edit, delete. It shows in a W4 thread.
- [ ] Keyboard and screen-reader basics:
  - [ ] The step rail is a nav.
  - [ ] Switches and chips are real controls.
  - [ ] Calendar days are buttons with labels ("Dec 12, blocked").
  - [ ] Drag-to-reorder photos has keyboard move buttons.
  - [ ] Dialogs trap focus.
- [ ] `npm run web:typecheck` passes.
- [ ] `W5-hosting/BUILD-NOTES.md` (in the main checkout) has screenshots in `build-png/`, "Backend changes" (if any) and "Ship at cutover".
