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
- `qa-w2-ready-1206@rentyourride.ca` (id `35ef081f-2ecf-4cf7-b613-f00e5237b466`): registered through the API, then SQL `email_verified=true, phone_verified=true, license_verified=true, credits_balance=50.00, onboarding_completed_at=now(), phone='+12045550142'`. Travel credit is now 0.00 (spent on test bookings).
- `qa-w2-pending-1206@rentyourride.ca` (id `8eea000d-ac78-4a29-8a99-141390df8637`): `email_verified=true, phone_verified=true, license_verified=false, license_verification_status='pending_review', onboarding_completed_at=now(), phone='+12045550142'`.
- `qa-w2-invite-1206@rentyourride.ca` (id `769a3d19-f0a7-466b-8bb2-3e698be93e2d`): signed up in the browser on fedev through `/r/LYB2JFZA` (that is `qa-guest@rentyourride.ca`'s existing invite code; no new code was generated). Then SQL `email_verified=true, phone_verified=true, license_verified=true, onboarding_completed_at=now(), phone='+12045550143'` and a Stripe test Visa 4242. Credit is now 18.70.
- `qa-w1-web-1206a@rentyourride.ca` (from W1): a Stripe test Visa 4242 attached; account otherwise unverified (used for the Finish-your-checks test).

Ride (QA-owned, host Dana): **Section 3 QA Ride** `c9f4286c-cc81-419a-a2bf-dad43a008f7d`: SQL `delivery_enabled=true, delivery_price=40.00, delivery_radius_km=15` (it had no delivery set up).

Stripe **test** cards attached: ready account: 4242 (default), `pm_card_authenticationRequired` (3184), `pm_card_authenticationRequiredSetupForOffSession` (0446), `pm_card_chargeCustomerFail` (0341); pending and invite accounts: 4242. One test PaymentIntent was left in `requires_action` when a headless browser closed during a 3DS challenge (test mode, harmless).

Bookings created on bedev (all test data):

| Guest | Ride | Dates | Result |
|---|---|---|---|
| ready | Malibu (instant) | Dec 15 to 17 | Confirmed, $6.30 credit used |
| ready | Mack CV | Dec 23 | Request pending (the 3DS card test) |
| pending | Mack CV | Dec 26 to 28 | `awaiting_verification` (Request saved) |
| ready | Section 3 QA Ride, with delivery to Portage Ave and Main St | Feb 9 to 11 | Request sent, then **declined by Dana** through the API |
| ready | Ride `eb21dde3` | Feb 20 to 22 | Request sent; SQL set `reply_deadline` to a minute ago on bedev; the 5-minute expiry job cancelled it as `reply_timeout` |
| ready | Section 3 QA Ride | Mar 17 to 19 | Request sent by an accessibility test run, then declined by Dana |
| invite | Malibu (instant) | Mar 2 to 4 | Confirmed, $6.30 credit used (25.00 to 18.70) |

Failed or blocked attempts created no bookings.

## Tested (bedev API, local dev server and fedev)

| Case | Result |
|---|---|
| Instant ride, travel credit applied | You're booked, credit deducted |
| Request ride with a 3DS card (3184) | Stripe challenge, then Request sent |
| Account with only licence in review | Request saved (`awaiting_verification`), no hold |
| Declining card (0341) | Card declined screen |
| Unverified account | Finish your checks link, trip details kept |
| Search with dates | A booked ride (Malibu Dec 15 to 17) is excluded; free dates include it |
| Booking dates that are already taken | Those dates just got booked screen |
| Weekly discount (Mack, 8 days) | $52 off shown correctly |
| Delivery inside the radius (Portage Ave and Main St, real Google suggestion, on fedev) | Booked as a request with the drop-off address saved and the $40 fee in the total |
| Delivery outside the radius (Steinbach, 15 km radius) | Blocked: "This host delivers within 15 km of the ride. Pick an address closer by or choose pick up." |
| Delivery with no address | "Enter the address where the host should drop it off." |
| Host declines a real request (Dana, API) | Booking becomes `declined`; the Host can't take this trip screen shows with the host's name |
| Request not answered in time | Expiry job sets `cancelled` / `reply_timeout`; the Request expired screen shows with the host's name |
| Invite code end to end | Landing at `/r/CODE`, sign up on fedev, account gets $25.00; at checkout the credit applied is $6.30 (35% of the trip price, shown as "covers the trip price") and the balance drops to $18.70 |
| Map on fedev | Loads (only fails on localhost because of the Google key referrer) |

The Host declined and Request expired screens are not linked from anywhere on the web yet. They are the destinations for notification and email links (`/find-your-car/:id/result/host-declined` and `/request-expired`) and for the trip page in W3.

## Keyboard and screen-reader pass

Tested with real key events in headless Chrome on fedev (Where combobox, date pop-up, filters drawer, gallery lightbox, share menu, map pins, checkout, every dialog). Fixed along the way:
- **Date pop-up (search bar):** focus now moves into it on open and returns to the Start or End button on Esc (it was dropped to the page). The day grid used `role="grid"` without rows, now a plain labelled group; weekday letters are hidden from screen readers because every day already says its weekday.
- **Radio groups** (Pick up/Delivery, filter chips, make list): each group was one tab stop per option with no arrow keys. One shared helper (`components/ui/radioGroups.ts`) now gives one tab stop per group and arrow, Home and End keys, like native radio buttons.
- **Gallery lightbox:** focus now returns to the photo you opened it from on Esc (it was lost), and Tab stays inside it.
- **Result screens:** focus moves to the title when a result replaces the checkout, so it is announced.

Already fine: Where combobox (ARIA roles, arrow keys, Enter, Esc, active option announced), every `Dialog` (labelled, modal, focus trap, Esc, focus returns), filters drawer, share menu, map pins (each is a button labelled with ride name and price), checkout fields (all labelled, error is `role="alert"`), travel credit switch.

Not covered: a real screen reader (VoiceOver) listening pass, and map pin clustering at higher zoom-outs.

## Board comparison

Side by side with the boards (`reference-html/` rendered to PNG). Captures are in `build-png/` at 1440 and 390, light and dark: `checkout-pickup`, `checkout-delivery`, `checkout-finish-checks`, `result-booked`, `result-sent`, `result-saved`, `result-declined`, `result-dates`, `result-host-declined`, `result-request-expired`, `licence-under-review`, `search-results`, `search-no-match`, `search-not-served`, `search-filters-drawer`, `search-where-popover`, `search-dates-popover`, `listing-mack`, `search-winnipeg`.

Fixed after the comparison: results now sit in one white card with tinted inner panels and tinted secondary buttons (they were loose on the page, so secondary buttons disappeared); the current timeline step has the centre dot and is yellow for licence checks; copy now matches the board ("Card declined", "Those dates just got booked", "[Host] can't take this trip", "Your request expired").

Remaining differences:
- **Checkout:** extras tiles only for extras the ride offers; "[Host] usually replies within [time]" omitted until the API sends a reply time; "Back to the ride" link added; address field shows "Use current location" in its dropdown when focused.
- **Listing:** "Back to rides" link added; host bio with Read more between the host row and perks; video badge only when the ride has a video.
- **Result screens:** header highlights Explore instead of Trips; Request sent omits "Usually replies within [time]"; Request saved shows a shield badge between the text and the card (the board has none).
- **Not in [city]:** the board has "Notify me" and "List my ride here" buttons. The build uses the app's flow: email field (hidden when signed in) with "Bring Rent Your Ride to [city]", then "List my ride here". Spec says "uses the app's endpoint"; say if you want the board's two buttons instead.
- **Filters drawer:** vehicle-type options show counts and zero-count options are greyed out, as you asked.
- **Invite page (`/r/CODE`, `/invite`):** not part of the W2 boards and still in the old style (emoji gift, system-font buttons, "Rent a car" copy, "Sign up with Apple" button that just goes to the email form). Worth a pass in a later section.

## Not tested yet / open items

- Apple and Google sign-in on checkout (left for you to test on fedev).
- Host reply time is left out of the listing's host row and the request screens until the API sends `hostReplyTime`.
- Dead CSS: `.hm-search*` in `home-ui.css` and legacy `checkout.css` / `listing.css` classes (lightbox styles in `listing.css` are still used).
- **Design-review pages are testing-only.** `/dev/ui` and `/dev/results/:kind` (booked, sent, saved, declined, dates: the result screens with sample data) are hidden and noindex. They are registered only when `import.meta.env.MODE !== 'production'` (`App.tsx`), so they exist on fedev (`build:dev`) and not in `build:prod`. `scripts/assert-web-prod-env.sh` fails a production build whose `dist` contains any of their markers (`"/dev/ui"`, `/dev/results/:kind`, the two page titles). Checked: the production build has none of them, the testing build has all four, and the guard fails on a leaked fixture and passes on the clean production output. Nothing to remove at cutover.

## Ship at cutover

1. Deploy the API (commits `6f55e47`, `51d4e9d`) to production. The web checkout sends `supportsAuthentication: true`; if the API is not deployed first, cards that ask for bank verification fail exactly as today, nothing else breaks.
2. Deploy the web build from `web-redesign`.
3. After the API deploy, make one real booking with a card that asks for bank verification, then cancel it. (Stripe test cards don't work against the live API, so this check can't be done earlier.)
