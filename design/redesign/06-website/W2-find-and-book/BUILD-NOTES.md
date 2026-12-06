# W2 Find and book: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Screenshots: `build-png/` (search and listing at 1440 and 390, light and dark, taken on fedev; booking result states at 1440 light, taken against bedev from the local dev server).

## What was built

- **Search**: search bar (Where / Start / End, popovers), results page with list + map, filter chips and the Filters drawer, client-side sort/filter, filters kept in the URL.
- **Listing**: gallery (hero + 4 tiles, lightbox, phone strip), host row, perks, features, reviews or new-host panel, area map, sticky price card with the dates picker (host rules and blocked ranges), phone bottom bar. GA4 `view_item`.
- **Checkout**: pickup or delivery (with radius check), extras, optional message to the host, saved card / change card / add card, one terms line next to the button (no checkbox), sticky summary with free-cancellation date, weekly/monthly discount, trip fee, travel credit (on by default). GA4 `begin_checkout`, `add_payment_info`, `booking_requested`, `booking_confirmed`, `booking_saved`.
- **Result screens**: You're booked, Request sent, Request saved, Payment declined, Dates just got booked, Host declined, Request expired, Finish your checks. The screen is chosen by the booking's real status (this also fixes the old bug where a non-instant ride could show "booked").
- **Licence under review** page (`/licence-under-review`), reached from the in-review row on `/verify-licence`.
- **Trips**: bookings with status `awaiting_verification` now show under Upcoming/pending instead of disappearing.
- **3DS**: cards that need bank verification now work on the web (see Backend changes).

### Search is not paged
`GET /v1/listings/search` returns every ride in the radius, so client-side filters cover all results. The API caps `radiusKm` at 100. For distances over 100 km the web re-queries without a location and filters by distance in the browser.

## Backend changes

Both are in `apps/api/src/payments/payments.service.ts` (+ booking service/exception), commits `6f55e47` and `51d4e9d`.

1. **Bank verification (3DS) for the booking hold.** Today a card that needs verification just fails (app too). Now, **only when the request body has `supportsAuthentication: true`** (sent by the web only), the hold is created with `use_stripe_sdk: true` and the API replies `402 { code: 'PAYMENT_AUTHENTICATION_REQUIRED', clientSecret, paymentIntentId }`. The web completes the step with Stripe and retries the booking with the **same Idempotency-Key** and `stripePaymentIntentId`; the API accepts the authorised `requires_capture` PaymentIntent (metadata `purpose: booking_preauth`). **Without the flag, behaviour is exactly as today** (`off_session: true`), so existing app builds are unaffected. The hold is still only a hold: nothing is charged before the host accepts.
2. **`return_url` fix.** My first version of (1) made Stripe ask for a `return_url`. The flagged path now also sets `payment_method_types: ['card']`. The spec `booking-preauth-authentication.spec.ts` asserts it; 287/287 API tests pass.

Deployed to **bedev** with this branch. **Production only at cutover.**

## Bedev data changes (dev only, nothing on production)

Accounts (password `W1Testpass!2026`):
- `qa-w2-ready-1206@rentyourride.ca` (id `35ef081f-2ecf-4cf7-b613-f00e5237b466`): registered through the API, then SQL `email_verified=true, phone_verified=true, license_verified=true, credits_balance=50.00, onboarding_completed_at=now(), phone='+12045550142'`.
- `qa-w2-pending-1206@rentyourride.ca` (id `8eea000d-ac78-4a29-8a99-141390df8637`): `email_verified=true, phone_verified=true, license_verified=false, license_verification_status='pending_review', onboarding_completed_at=now(), phone='+12045550142'`.
- `qa-w1-web-1206a@rentyourride.ca` (from W1): a Stripe test Visa 4242 attached; account otherwise unverified (used for the Finish-your-checks test).

Stripe **test** cards attached: ready account: 4242 (default), `pm_card_authenticationRequired` (3184), `pm_card_authenticationRequiredSetupForOffSession` (0446), `pm_card_chargeCustomerFail` (0341); pending account: 4242.

Bookings created on bedev by these accounts (test data): Malibu Dec 15 to 17 (instant, confirmed, used $6.30 travel credit: balance 50.00 to 43.70), plus request bookings on Mack CV (3DS test, and the pending account's saved request). Failed attempts created no bookings.

## Tested (bedev API, local dev server and fedev)

| Case | Result |
|---|---|
| Instant ride, travel credit applied | You're booked, credit deducted |
| Request ride with a 3DS card (3184) | Stripe challenge, then Request sent |
| Account with only licence in review | Request saved (`awaiting_verification`), no hold |
| Declining card (0341) | Payment declined screen |
| Unverified account | Finish your checks link, trip details kept |
| Search with dates | A booked ride (Malibu Dec 15 to 17) is excluded; free dates include it |
| Booking dates that are already taken | Those dates were just booked screen |
| Weekly discount (Mack, 8 days) | $52 off shown correctly |
| Map on fedev | Loads (only fails on localhost because of the Google key referrer) |

## Not tested yet / open items

- Delivery: the Delivery option adds the host's fee to the total and asks for an address (tested). Picking a real address from Google suggestions and the radius check are not tested, and no bedev ride has a delivery radius set. Host-declined and expired from a real booking, invite-code path, Apple/Google sign-in on checkout, map pin clustering.
- Keyboard and screen-reader pass (combobox, dialog focus trap, map pin labels) was only spot-checked.
- Host reply time is left out of the listing's host row until the API sends `hostReplyTime`.
- Listing and checkout in dark and at 390 were checked locally; fedev captures are only search and listing.
- Dead CSS: `.hm-search*` in `home-ui.css` and legacy `checkout.css` / `listing.css` classes (lightbox styles in `listing.css` are still used).
- Each result screen still needs a side-by-side check against its board PNG in light and dark.

## Ship at cutover

1. Deploy the API (commits `6f55e47`, `51d4e9d`) to production. The web checkout sends `supportsAuthentication: true`; if the API is not deployed first, 3DS cards fail exactly as today, nothing else breaks.
2. Deploy the web build from `web-redesign`.
3. Re-run the 3DS test with a Stripe test card in a staging environment pointing at the production API before opening to guests (never use a live key in git).

## Board comparison (checkout, 1440 light)

Compared against `WebCheckout.png`: same section order and layout. Differences: extras tiles show only the extras the ride offers; the "[Host] usually replies within [time]" line is left out until the API sends a reply time; a "Back to the ride" link was added above the title. The delivery address field uses the shared Where field, so "Use current location" appears in its dropdown when focused (not visible in the closed-field screenshot). Other boards are HTML only and have not been compared yet.

## Board comparison (listing, 1440 light)

Compared the fedev capture with `WebListing.png`: same title/pill/rating header, 1 + 4 gallery with "Show all", host row, sticky price card with Pick up/Return and Continue. Differences: a "Back to rides" link above the pill, the host's bio (with Read more) between the host row and the perks, and the video badge only appears when a ride has a video. The lower sections (features, reviews, area map) were checked locally, not in this fedev capture.
