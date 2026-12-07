# W2 · Find and book (website)

Branch `web-redesign`, fedev only, same rules as W1. **Product rules come from the app's `design/redesign/02-find-and-book/SPEC.md`, sections 1b–10** (search, dates, filters, listing, review and request, verification, request sent / saved / booked) and its "Backend changes" and "Answers" sections. The website calls the same endpoints with the same parameters as the app. Where this file and the app SPEC disagree, ask; don't guess.

**Boards and sources:**
- Desktop: `reference-html/`.
  - WebSearch: search list + map.
  - WebSearchPopovers: Where dropdown, two-month dates pop-up, make and model picker, loading skeleton.
  - WebFilters: the full filters drawer.
  - WebListing.
  - WebCheckout: review and request.
  - WebConfirmed: request sent.
  - WebBookStates: you're booked, request saved, licence under review, 7-day discount summary, travel credit summary, new-host listing.
  - WebVerify: first-booking licence check (built in W1).
  - WebEmptyStates: no results, city not served.
  - WebErrorStates: payment declined, dates just booked, host declined, request expired.
- Phones (< 768): follow the app's PNGs in `design/redesign/02-find-and-book/reference-png/` (01b–10).

Use the W1 components (`ListingCard`, `Dialog`, `Chip`, `TextField`, `StateScreen`, …). Don't create new versions of them.

## 1. Search bar (homepage hero and search page)
- **Where:**
  - Typing opens the dropdown: "Use current location" (asks the browser only on click), Places suggestions, then up to 5 recent searches. Recent searches are kept in `localStorage`, the same as the app's device-only rule.
  - Keyboard: ↑ ↓ Enter Esc. ARIA combobox.
- **Dates:**
  - The pop-up shows two months side by side (one month on phones, as a bottom sheet).
  - Pick up and return times sit at the top. Times only offer the host's hours when a listing is known; otherwise use 30-minute steps.
  - Booked days are greyed only on a listing page.
  - Buttons: "Clear" and "Show rides · N days".
- On phones the bar becomes the app's compact search pill, which opens a full-screen sheet (Where, then Dates).
- Remove "More advanced search" from the hero. The filters live on the search page.

## 2. Search results (`/find-your-car`)
- **Layout:** list on the left (2 columns of `ListingCard`, 3 on very wide screens) and a sticky map on the right with price pins. Hovering a card highlights its pin. Clicking a pin scrolls to and highlights the card. "Search as I move the map" is off by default.
- **Header:** "[n] rides in [place]" and "[dates] · prices include all fees".
- **Quick chips:** Instant book, Delivery, the top vehicle type, under $X. Then **Filters** with a count badge.
- **Card total:** each card shows the trip total for the chosen dates (the app's `quotePricing` total) under the daily price.
- **Live bug fixes (PARITY.md section 6):**
  - Search must pass the chosen dates, so rides booked on those dates drop out.
  - Every filter on the page must change the results. Use exactly the parameters the app's search sends.
  - If the API doesn't support a filter the app shows, add it under "Backend changes" in BUILD-NOTES and hide that filter until it's added. No dead controls.
- **Filters drawer** (WebFilters): the full list from the app's 4.
  - Sort, price range, distance, quick picks, vehicle type, features (show all 12), make and model (picker), year, colour, transmission, fuel, kilometres per day.
  - "Clear all" and "Show N rides". N updates live using a count-only request, debounced.
  - Filters are kept in the URL query, so results can be shared and the back button works.
- **Sort:** accept `?sort=` (best, price-asc, price-desc, closest, trips-asc), as added in W1.1.
- **States:**
  - Loading skeleton.
  - No results: "Clear filters" and "Change dates".
  - City not served: "Notify me", which uses the app's endpoint, and "List my ride here".
  - Map failed to load: the list still works.
- **Favourites:** the heart on cards works. Signed-out people get the "Create an account to book" dialog, and the pending favourite is applied after sign-in (`ryr.pendingFavorite`).

## 3. Listing (`/find-your-car/:listingId`)
WebListing on desktop, the app's 5a–5e on phones.
- **Photos and video:** a gallery with up to 5 photos and "Show all", which opens a lightbox with keyboard arrows. The muted video tile plays inline.
- **Header:** title (from `rideName`), rating and trips or "New host", type · transmission · seats.
- **Instant book** explainer, **Longer trips cost less** (the listing's weekly and monthly discounts), **km included**, features, description, reviews (or the "No reviews yet" new-host panel), the area map (exact address only after booking), host card.
- **Sticky price card:**
  - $/day, Pick up / Return (opens the dates pop-up with booked days greyed and the host's hours), **Continue**.
  - The breakdown: days × rate, discount line, trip fee, total, km included.
  - "Free cancellation until …".
- Keep the pre-rendered listing meta and OG image from the deploy script.

## 4. Review and request (`/find-your-car/:listingId/checkout`)
WebCheckout, plus the summary panels in WebBookStates.
- **Sections:**
  - How you'll get it: pick up, or delivery with an address field (Places) and "Use current location", checked against the host's radius.
  - Extras: prepaid fuel, unlimited km, prepaid cleaning, each with a toggle; lines fade into the summary.
  - Say hi (optional message).
  - Pay with: the saved card, or add a card with Stripe Card Elements (keep the SetupIntent flow).
  - Terms line with links.
  - **Request to book** or **Book instantly**.
- **Summary card:**
  - Days × rate, the discount line (weekly or monthly, deep teal), extras, delivery, trip fee (10% of the discounted rental), total (CAD), km included (updates with dates and unlimited km).
  - **Travel credit:** load `GET /v1/referrals`, show the toggle, cap at `quote.travelCreditCap`, and send `useTravelCredit` / `creditsToApply` as the app does. Credit never covers the trip fee.
- **Verification:**
  - A booking answered with `VERIFICATION_INCOMPLETE` opens the licence check (`/verify-licence`) with the checkout kept in router state.
  - Licence under review: the request is saved, and the "Request saved" screen shows.
- **3DS:**
  - If the hold needs authentication, call `stripe.handleNextAction` and then retry the confirmation.
  - On failure, show the **Payment declined** state: "Use another card" / "Try again".
- **Result screens**, chosen by the booking's real status (live bug fix: never show "Booking confirmed" unless the status is confirmed):
  - Instant book → **You're booked!**, with Add to calendar (.ics), Get directions, Message host and View my trip.
  - Request → **Request sent**, with a timeline: sent, host reviewing (up to 8 hours), you're booked, check in.
  - `awaiting_verification` → **Request saved**, with a timeline: saved, checking your licence, sent automatically.
- **Errors:**
  - Dates just booked: "Pick new dates" / "Similar rides".
  - Host declined: no charge; show rides for the same dates.
  - Request expired: no charge; "Request again" / "Find another ride".
  - Card declined.
  
  These are reached from notifications and emails, through the trip page in W3. Build the screens now.

## 5. Licence under review
The app's 7b, as a web page (WebBookStates panel 3), reached from checkout and from the W1 licence page.
- A timeline, then "You can still request rides", "Keep browsing", and "Taking longer than a day? Contact support".
- Link `/verify-licence` from "Request saved" and from this page (the W1.1 to-do).

## 6. Analytics
GA4 events: `search` (place, days, filter count), `view_item` (listing id, price), `begin_checkout`, `add_payment_info`, `booking_requested`, `booking_confirmed`, `booking_saved`. No personal data in the events.

## Done when
- [ ] Every screen above matches the boards at 1440 and 390 wide, in light and dark.
- [ ] Keyboard and screen-reader basics work (combobox, dialogs trap focus, map pins have labels).
- [ ] On fedev against bedev:
  - [ ] search with dates excludes booked rides;
  - [ ] every visible filter changes the results;
  - [ ] instant book, request, licence-pending request, delivery, extras, weekly discount, travel credit and 3DS (Stripe test card 4000 0025 0000 3155) all work end to end;
  - [ ] each result screen matches the booking's status.
- [ ] `npm run web:typecheck` passes. `W2-find-and-book/BUILD-NOTES.md` has the screenshots in `build-png/` and lists "Backend changes" (if any) and "Ship at cutover" items.
