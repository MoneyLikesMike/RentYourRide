# Website parity review (Prompt W0) — Dec 6, 2026

Review only. No code changed, nothing deployed. Compares `apps/web` with the app and the app SPECs.

**Status key:** missing · old design, works · old design, partly works (what's missing) · broken.

---

## Summary

- **Works today, old design:** log in, verify email, favourites, contact information, change email, delete account, payment cards (add, default, remove), search and listing pages, trips list, host accept / decline, your rides (list, publish, delete), the empty payouts page.
- **Partly works:** about half of the app's features. The usual gaps are newer endpoints the web never calls, and flows built before the redesign (6-step wizard, 8-slot check-in list, inline error text instead of state screens).
- **Missing entirely:** extend trip, cancel preview, after-trip charges, return inspection, report an issue, reviews, travel credit, notification inbox, help centre, message search / archive / mute / block / report, automatic messages, smart pricing, host calendar page, payout dashboard detail, settings, tax, bank change.
- **Broken:** see section 6, items 1 to 9.

## 1. Feature parity

### A. Get started

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Welcome / home | `WelcomeScreen.js`, `HomeScreen.js`, `components/RoadScene.js` | `/` · `HomePage.tsx`, `HomeDiscoveryStrips.tsx` | old design, partly works: marketing landing page with search and three strips; no welcome screen, category chips, verification progress banner, or notifications bell | App: `GET /v1/listings/search`, `/v1/users/me`, `/v1/users/me/in-app-notifications*`. Web: search only | |
| Sign up (Apple / Google / email, terms) | `SignUpScreen.js`, `AuthScreen.js`, `components/AgreeTermsSheet.js`, `useSocialAuth.js` | `/signup` · `SignupPage.tsx`, `auth/AuthContext.tsx`, `api/auth.ts` | old design, partly works: no required terms checkbox and no `acceptedTerms: true` in the register payload (verified: not in `apps/web/src`); no `referralCode`; an unwired "Send me updates" checkbox; no terms sheet or `POST /v1/auth/accept-terms` for new Apple / Google people; lands on `/` instead of phone verification | App: `POST /v1/auth/register` (`acceptedTerms`, `referralCode?`), `/apple`, `/google`, `/accept-terms`. Web: register, apple, google only | |
| Log in | `LoginScreen.js`, `AuthScreen.js` | `/login` · `LoginPage.tsx` | old design, partly works: a "Remember me" checkbox that does nothing; does not check `termsAcceptedAt` / `onboardingCompletedAt` | Same, minus `accept-terms` | |
| Verify phone | `VerifyPhoneScreen.js`, `PhoneVerificationScreen.js`, `AddPhoneNumberScreen.js` | no sign-up step; modal only from `/profile/contact-information` · `PhoneVerificationModal.tsx` | old design, partly works: not in sign-up; no `channel`; "Call me instead" disabled; no resend timer | App: `POST /v1/auth/start-phone-verification {phoneNumber, channel}`, `/finish-phone-verification {code}`. Web: no `channel` | App uses a 30 s resend timer and voice when `voiceAvailable` |
| Verify email | `EmailVerificationScreen.js`, `ChangeEmailScreen.js`, `components/verify/VerifyBeforeBookingSheet.js` | `/verify-email`, `/confirm-email-change` | old design, works | Same endpoints | |
| Forgot / reset password | `ForgotPasswordScreen.js`, `ResetLinkSentScreen.js`, `ResetPasswordScreen.js`, `ResetLinkExpiredScreen.js`, `PasswordChangeSuccessScreen.js` | `/forgot-password`, `/reset-password` | old design, partly works: inline text instead of "link sent" and "link expired" states | Same: `POST /v1/auth/password/forgot`, `/reset` | |
| Finishing sign-up (resume) | `navigation/signupRoute.js`, `AuthContext.js` | none (`AuthContext.tsx` ignores `termsAcceptedAt`, `onboardingCompletedAt`) | missing | App reads `GET /v1/users/me` fields + `POST /v1/auth/accept-terms` | |

### B. Find and book

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Search (list and map) | `SearchResultsScreen.js`, `components/ResultsMap.js` | `/find-your-car` · `FindYourCarPage.tsx`, `ListingsMap.tsx` | old design, partly works: searches without `start` / `end`, so booked rides stay in the results; no pin clusters, instant-book bolts, "search this area", "my location" | App: `GET /v1/listings/search` with `city, q, latitude, longitude, radiusKm, start, end`. Web: same without `start` / `end` | |
| Filters | `ResultsFiltersSheet.js` | `FindYourCarPage.tsx` | **broken**: only price, vehicle type and instant-only filter the list (`:693-717`, verified). Features, make, year, model, colour, transmission, fuel, km per day and delivery are stored and ignored; Make and Model dropdowns only list "Any" | Both filter on the client | No distance sort or price histogram |
| Dates | `CalendarScreen.js` (booking mode) | native `<input type="date">` on home and search; `BookingCalendarModal.tsx` on the listing | old design, partly works: modal blocks `blockedRanges` only; no host time windows or min / max trip length checks | `GET /v1/listings/:id` on both | The app rejects disallowed trip lengths before checkout |
| Where-to / Places | `WhereToScreen.js`, `components/GooglePlacesAutocompleteField.js`, `utils/recentSearches.js` | `PlacesAutocomplete.tsx`, `api/maps.ts` | old design, partly works: no recent searches, no "current location" outside checkout | Same maps-proxy autocomplete and details. Web adds `POST /v1/geocode/reverse` | |
| Listing detail | `VehicleDetailScreen.js`, `ListingPhotoGalleryScreen.js`, `UserProfileScreen.js` | `/find-your-car/:listingId` · `ListingDetailPage.tsx`, `PhotoLightbox.tsx` | old design, partly works: **no guest reviews on the page** (only in JSON-LD, `:785-790`); host card not clickable; no instant-book callout, extras preview, pickup hours or discounted CTA | App also calls `GET /v1/users/:id/public-profile` | Gallery, features, map circle, share and favourites work |
| Review and request (checkout) | `BookingCheckoutScreen.js`, `AddCardScreen.js` | `/find-your-car/:listingId/checkout` · `CheckoutPage.tsx`, `AddCardPanel.tsx` | old design, partly works: no travel credit; no Apple Pay; no inline date edit; no free-cancellation row; no terms checkbox; no pre-submit verify sheet; intro message required (optional in the app); no declined-card marker | App: `POST /v1/bookings/quote`, `GET /v1/referrals`, `POST /v1/bookings` (`Idempotency-Key`, `useTravelCredit`, `creditsToApply`), `POST /v1/payments/payment-intent`. Web: quote, booking and SetupIntent only | |
| Request sent and instant-book confirmed | `RequestSentScreen.js`, `YoureBookedScreen.js` | inline block in `CheckoutPage.tsx:538-569` | old design, partly works, **with a bug**: `CheckoutPage.tsx:506` treats a booking as confirmed when `booking.status === 'confirmed' \|\| listing.instantBooking === true` (verified). An instant-book ride whose booking is `awaiting_verification` is shown as "Booking confirmed" | App routes on `saved.status` | Only "Back home" and "Find another ride" links |
| Request saved while the licence is reviewed | `RequestSavedScreen.js` | none | missing | App routes on `status === 'awaiting_verification'`. Web ignores it | `utils/trips.ts:70-74` also drops `awaiting_verification` from trip lists, so saved requests are hidden |
| Card declined | `CardDeclinedScreen.js` | raw error text | missing | App maps card errors to a screen and flags the card | |
| Dates just booked | `DatesJustBookedScreen.js` | raw error text | missing | | |
| Empty search | `EmptyVehicleSearchScreen.js` | plain text (`FindYourCarPage.tsx:1415-1421`) | old design, partly works: no city-request form, no "List my ride here" | App: `POST /v1/city-requests`. Web: none | |
| Licence verification (Didit) | `VerifyBeforeBookingSheet.js`, `LicenseVerificationPendingScreen.js`, `services/diditLicenseFlow.js` | `LicenseVerificationModal.tsx` (from Account), `/didit/callback` | old design, partly works: never starts from checkout (static text points to Account settings); no combined email + phone + licence sheet; callback checks once instead of polling | App: `POST /v1/verification/didit/session`, `/abandon`, polls `GET /v1/users/me` every 4 s. Web: same calls, no polling | |

### C. Trips

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Trips list (guest / host) | `RentalManagerScreen.js`, `utils/tripsList.js` | `/profile/trips`, `/requests`, `/active`, `/history`, `/agreements` · `TripsPage.tsx`, `TripsSectionPages.tsx` | old design, partly works: old six-tile hub; no guest / host toggle, ride filter, earnings header or review reminder; `splitBookingBuckets` drops `awaiting_verification` | `GET /v1/bookings?role=guest\|host` on both | `TripsAgreementsPage` filters on web-signed fields, so trips signed in the app never show |
| Trip detail (upcoming, in progress, past + receipt) | `GuestBookingDetailsScreen.js`, `components/trips/UpcomingTrip.js`, `ActiveTrip.js`, `PastTrip.js`, `ClosedTrip.js` | `/profile/trips/:bookingId` · `TripBookingDetailPage.tsx` | old design, partly works: basic status, dates, price and links. No state-specific views, countdown, check-in / return photos, readings, card last4, after-trip charges, review prompt, agreement link or host profile | `GET /v1/bookings/:id` on both | |
| Check-in and return photos | `GuestCheckInScreen.js`, `CheckInGuidelinesScreen.js`, `CheckInCamera.js`, `GuestVehicleConditionPhotosScreen.js`, `HostCheckInScreen.js`, `HostVehicleConditionPhotosScreen.js` | `/profile/trips/:bookingId/check-in`, `/check-out` · `TripCheckInOutPage.tsx`, `CheckInConditionPhotos.tsx` | old design, partly works: uploads and attaches photos, but the contract differs (see below) | App also calls `POST …/readings`. Web does not | |
| Rental agreement: view and sign | `GuestRentalAgreementScreen.js`, `CompletedRentalAgreementScreen.js`, `HostRentalAgreementScreen.js`, `HostRentalAgreementSignScreen.js` | sign step in `TripCheckInOutPage.tsx`; list in `TripsAgreementsPage` | old design, partly works: signs at check-in; no completed-agreement view; no two-word name check; no pre-sign check of photos and fuel; asks to sign again at check-out | App: `POST …/agreement/sign {name}` then `POST …/trip/start`. Web: `{role, signature}` at check-in and check-out | |
| Extend trip (+ result) | `ExtendTripScreen.js`, `ExtensionResultScreen.js` | none (a badge links to the detail page, which has no extend UI) | missing | App: `POST …/extension/quote {newEndMs}`, `POST …/extension {newEndMs, stripePaymentIntentId?, guestMessage?}`. Web has neither | |
| End trip / return | `GuestCheckoutScreen.js`, `GuestCheckoutTripCompleteScreen.js`, `HostCheckoutScreen.js`, `HostCheckoutTripCompleteScreen.js` | `/check-out` · `TripCheckOutPage` in `TripCheckInOutPage.tsx` | old design, partly works: no return readings; extra signing step; calls `complete` once both have checked out (`bookingLifecycleSync.ts:157-159`) instead of waiting for the host inspection and charges | App: `checkout/start`, `lifecycle {guestCheckedOutAt}`; trip stays `checkout_pending` until the host inspects. Web also calls `complete` | |
| Review (guest) | `GuestHostReviewScreen.js`, `ReviewSentScreen.js` | none | missing | App: `POST …/reviews {role:'guest', rating, text, compliments, privateNote}` | |
| After-trip charges (guest) | `GuestAfterTripChargesScreen.js` | none | missing | App: `POST …/after-trip-charges/help` | |
| Cancel with refund preview | `CancelTripScreen.js`, `TripCancelledScreen.js` | modal in `TripBookingDetailPage.tsx:388-420` | old design, partly works: cancels with `{}`; no preview, no reason, no cancelled screen | App: `GET …/cancel-preview`, `POST …/cancel {cancelReason}`. Web: cancel only | |
| Trip ending soon | `TripEndingSoonScreen.js` | an "Ending soon" badge only (`utils/trips.ts:137-139`) | missing | | |
| Host: accept / decline a request | `hosting/HostRequestScreen.js`, `RequestResultScreens.js` | `TripBookingDetailPage.tsx:128-140, 301-320` | old design, partly works: accept and decline work; no reply countdown, guest verification chips, calendar-conflict check, earnings receipt or decline reason | App: `decline {reason}`. Web sends `{}` | |
| Host: booking details | `HostBookingDetailsScreen.js`, `hosting/HostExtensionScreen.js` | `TripBookingDetailPage.tsx` | old design, partly works: earnings and extension respond only; no no-show, payout schedule, check-in photos, return inspection or report links | App: `no-show`, `after-trip-charges` | |
| Host: return inspection and charges | `HostReturnInspectionScreen.js`, `HostTripClosedScreen.js` | none | missing | App: `GET …/after-trip-charges/preview`, `POST …/after-trip-charges {items}` | |
| Report an issue | `HostReportIssueScreen.js`, `ReportSentScreen.js` | none | missing | App: `POST …/reports {issues, note, photoUris}` | |
| Review the guest | `hosting/HostReviewGuestScreen.js`, `HostGuestReviewScreen.js` | none | missing | App: `POST …/reviews {role:'host', rating, text}` | |
| Host cancelled | `HostCancelledScreen.js`, `components/trips/ClosedTrip.js` | generic "Cancelled" | missing | | |

**Check-in and return contract (what the API expects)**
- **Upload:** `POST /v1/bookings/:id/condition-photos/file` takes multipart field `file` straight to the API (no presigned S3 upload; `bookings.controller.ts:297-364`). It accepts jpeg, png, webp and heic / heif, 32 B to 10 MB, and returns `{uri}`. The web's `uploadConditionPhoto` (`api/bookings.ts:240-250`) already matches.
- **Photo count and order** (`screens/CheckInCamera.js:34-67`):
  - Host check-in, guest return and host return need 8 photos, in this order:
    1. front
    2. driver side
    3. rear
    4. passenger side
    5. front seats
    6. back seats
    7. fuel gauge, then the fuel level (E, ¼, ½, ¾, F)
    8. odometer, then `odometerKm` greater than 0
  - Guest check-in adds licence front and licence back, so 10 photos.
  - Damage close-ups are optional, with a free-text damage note.
- **Attach:** `POST …/condition-photos {phase: 'pre' | 'post', uris: string[]}`. The API stores no per-photo angle, EXIF timestamp or GPS, only the ordered URIs. Edits are rejected after the party signs or ends checkout.
- **Readings:** `POST …/readings {phase: 'check-in' | 'return', fuel, odometerKm, photoCount?}`. The server stamps the time, not the location.
- **Lifecycle:** damage notes and `guestCheckedOutAt` go through `POST …/lifecycle`. The server strips any client-sent agreement, readings or photo keys. Status calls are `checkin/start`, `checkout/start` and `complete`.
- **Signing:** `POST …/agreement/sign {name}`. With `name`, the server requires at least two words and the check-in photos and readings. The app then calls `trip/start`.
- **Does the web match? No.**
  1. `CheckInConditionPhotos.tsx:12-21` hard-codes eight old slots (wrong side order, one "Interior", and "Proof of identification" on all four flows instead of two licence photos on guest check-in only).
  2. It never collects fuel, odometer or damage notes, and never calls `/readings`.
  3. It signs the agreement at both check-in and check-out and calls `complete` as soon as both have checked out (`TripCheckInOutPage.tsx:141-170`, `bookingLifecycleSync.ts:157-159`).

### D. Messages

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Inbox (filters, needs a reply / upcoming / by month) | `screens/MessagesScreen.js`, `context/MessagingContext.js` | `/messages` · `pages/MessagesPage.tsx`, `api/messaging.ts` | old design, partly works: no All / Unread / Hosting / My trips chips, no "needs a reply" with deadline, no "upcoming and now", no month grouping, no status pills | App: `GET /v1/conversations?archived=&filter=`, `GET /v1/conversations/unread-count`. Web: same list and unread-count, but never sends `archived` or `filter` | Web shows a flat list with Requested / Approved / Complete labels. Trip details link to `/messages` and never call `POST /v1/conversations/booking/:bookingId` |
| Archived inbox | `MessagesScreen.js` (archived view) | none | missing | App: `GET /v1/conversations?archived=true`. Web: no | |
| Search (everything / photos / places) | `screens/MessageSearchScreen.js` | none | missing | App: `GET /v1/messaging/search?q=&type=&take=`. Web: no | |
| Thread: trip banner | `screens/ChatThreadScreen.js` | `/messages` | old design, partly works: no trip card (photo, dates, status, link to booking) | App: `GET /v1/conversations/:id`. Web: list snapshot only; `getConversation` exists but is unused | Web header links to the public listing, not the booking |
| Thread: text, photos, system rows | `ChatThreadScreen.js`, `utils/chatCapabilities.js`, `utils/chatSystemLine.js` | `/messages` · `utils/chatCapabilities.ts` | old design, works | App and web both use `GET/POST /v1/conversations/:id/messages`, `POST …/messages/photo`, `POST …/read`. Web has no `before` pagination | Same media-lock rule on both (`pending_host`, `declined`, `cancelled`). App adds camera, up to 5 photos, optimistic bubbles |
| Thread: share location / send pickup spot | `ChatThreadScreen.js` | none | missing | App: `POST /v1/conversations/:id/messages/location`. Web: no | Web shows location messages as plain text |
| Thread: read receipts | `ChatThreadScreen.js` | `/messages` | old design, partly works: shows "Read" only, never "Delivered"; does not refresh read state while polling | App: `GET /v1/conversations/:id` (`counterpartLastReadAt`) and `POST …/read` every 6 s. Web: reads once on open | |
| Thread: quick replies, saved replies | `ChatThreadScreen.js` | none | missing | App: `GET /v1/messaging/host-settings` (`savedReplies`). Web: no | |
| Thread: pay-outside tip | `ChatThreadScreen.js` | none | missing | Client regex (`OFF_PLATFORM_RE`); server also flags `off_platform` | Warning banner when typing e-transfer, cash, PayPal and similar |
| Thread menu: mute, archive, report, block | `ChatThreadScreen.js`, `components/messaging/ChatOptionsSheet.js` | none | missing | App: `POST /v1/conversations/:id/{mute,archive,report,block}`. Web: no | API implements all four. Block is allowed only after the trip ends |
| Empty states | `MessagesScreen.js`, `ChatThreadScreen.js` | `/messages` | old design, works | none | |
| Message us / support case | `MessageUsScreen.js`, `MessageSentScreen.js`, `HelpScreen.js` | `/contact` · `pages/ContactPage.tsx`, `components/CrispChat.tsx` | missing (web uses the Crisp widget and mailto / tel) | App: `POST /v1/support/cases`, `POST /v1/support/photos`. Web: no | App has topic chips, booking picker, up to 3 photos and a case number |

**Live chat updates.** Neither the API nor either client uses WebSockets or SSE. Everything is polling plus push / SMS / email from `MessagingService.notifyNewMessage`. The app polls the inbox every 20 s (and on foreground) and an open thread every 6 s. The web polls unread-count every 20 s (plus browser notifications while the tab is hidden) and an open thread every 8 s. Same mechanism, so the web can keep polling. Gaps: the web doesn't re-fetch read state while polling, and has no `before` pagination.

### E. Hosting

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Wizard landing (earnings calculator, how it works) | `screens/hosting/ListYourRideScreen.js` | `/profile/list-your-ride` · `pages/ListYourRidePage.tsx` | missing (web goes straight to step 1 behind verification and payout gates) | none on landing | |
| VIN scan / type / decode | `HostVinScreen.js`, `ScanVINScreen.js`, `WhereIsMyVINScreen.js`, `VINAlreadyExistsScreen.js` | list-your-ride and edit-ride step 1 | old design, partly works: no barcode scan, no "where is my VIN", no duplicate-VIN screen | `GET /v1/listings/vin/:vin/decode` on both. App saves each step (`POST` / `PATCH /v1/host/listings`); web saves only at the end | VIN is read-only on edit |
| Tell us about your ride | `HostRideDetailsScreen.js` | step 1 · `PinAccuracyModal.tsx`, `PlacesAutocomplete.tsx` | old design, works | `POST/PATCH /v1/host/listings` on both | Web geocoding and pin accuracy are better than the app's (the app falls back to Winnipeg coordinates) |
| Photos and video | `HostPhotosScreen.js` | step 5 | old design, partly works: no guided slots or camera stencil; accepts 1–10 photos; video limit 60 s / 60 MB vs API 30 s / 50 MB | `POST /v1/host/listings/:id/photos`. App sends `slot`, `order`, `durationSec`; web sends `mediaType` only | A video over 30 s / 50 MB passes the web check and fails on the API |
| Describe, check-in / out instructions | `HostDescribeScreen.js` | step 6 | old design, works | `PATCH /v1/host/listings/:id` on both | Web caps the description at 500 characters, app at 1000. Web nests instructions under `extras` |
| Pricing and smart pricing | `HostPriceScreen.js`, `HostSmartPriceScreen.js` | step 3 | old design, partly works: price, km overage and discounts work; **smart pricing missing** | App: `GET /v1/listings/smart-price/suggest`, `PATCH … smartPricing {enabled, belowPct, minDaily, maxDaily}`, `dailyKm`. Web: none of these | App also shows take-home (25% host fee) and demand bars |
| Extras and delivery | `HostExtrasScreen.js` | steps 3–4 | old design, partly works: no `deliveryRadiusKm`, no `deliveryEnabled` | App sends `deliveryEnabled`, `deliveryPrice`, `deliveryRadiusKm`, `extras.*`. Web omits the first and last | |
| Host calendar (`PUT /blocked-days`) | `HostCalendarScreen.js` | step 2 modal · `ListRideCalendarModal.tsx` | old design, partly works: date-range modal only; no calendar page, ride switcher, booked-trip overlay, day sheet, or same-day turnover | App: `GET …/calendar?month=`, `PUT …/blocked-days {add, remove}`, `PATCH …/availability`. Web: `PATCH …/availability` only (changed-only since Dec 6) | Web can keep `PATCH /availability` for now, but the redesigned calendar should use `PUT /blocked-days` like the app |
| Hours, notice, trip length, same-day turnover | `HostHoursScreen.js`, `HostCalendarScreen.js` | step 2 | old design, partly works: web collects old dropdown strings; modal hours (`hoursOpen`, `hoursClose`, `open24Hours`) are dropped and never sent; no `noticeMinutes`, `turnoverMinutes`, `minTripDays`, `maxTripDays`, `byDay` hours | App: `PATCH … hours, noticeMinutes, turnoverMinutes, minTripDays, maxTripDays`. Web sends `extras.advanceNotice / shortestTrip / longestTrip` only | Needs the new notice options (see CONTENT.md item 11) |
| How guests book (instant vs approve) | `HostBookingModeScreen.js` | step 2 ("Instant booking" inside notice) | old design, partly works: no dedicated choice | `instantBooking` on both | Instant book must be separate from notice |
| Host standards | `HostStandardsScreen.js` (legacy) | modal at the end of step 6 | old design | none | The app removed this gate |
| Verify before publish, preview, you're live | `utils/verificationGates.js`, `ListingLiveScreen.js` | gates before step 1; "ready" modal | old design, partly works: gates come before step 1; no preview, no "you're live" screen | App: `GET …/preview`, `POST …/publish`. Web: publish only | |
| Your rides | `YourRidesScreen.js` | `/profile/your-rides` · `YourRidesPage.tsx` | old design, partly works: no payout-setup banner, earned-this-month card, draft progress or snoozed badge | App: `GET /v1/host/listings`, `/v1/payouts/requirements`, `/v1/payouts/summary`, `POST …/publish`. Web: listings, publish / unpublish, delete | |
| Manage a ride | `ManageRideScreen.js` | `/profile/edit-ride/:listingId` | old design, partly works: opens the 6-step wizard; no hub, snooze, stats, share, preview | App: `PATCH snoozedUntil`, publish / unpublish, preview, delete. Web: PATCH, availability, photos | |
| Automatic messages and saved replies | `AutomaticMessagesScreen.js` | none | missing | App: `GET/PUT /v1/messaging/host-settings`, saved-replies CRUD. Web: none | API has four triggers (booked, day before, before return, after checkout) |
| Host trips and requests | `RentalManagerScreen.js`, `screens/hosting/HostRequestScreen.js`, `HostExtensionScreen.js`, `HostBookingDetailsScreen.js`, `HostReturnInspectionScreen.js`, `HostTripClosedScreen.js`, `HostReportIssueScreen.js`, `hosting/HostReviewGuestScreen.js` | `/profile/trips/*` · `TripsPage.tsx`, `TripsSectionPages.tsx`, `TripBookingDetailPage.tsx`, `TripCheckInOutPage.tsx` | old design, partly works: no reply-countdown sorting, no Today / Pickup passed / Return overdue buckets, no ride filter, earnings card, after-trip charges, no-show, breakdown hold, report an issue, review the guest | Web `api/bookings.ts` lacks `no-show`, `after-trip-charges*`, `breakdown-hold`, `reports`, `readings`, `reviews` | See section C for the guest side |

### F. Payouts

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Stripe Custom setup | `hosting/HostPayoutStartScreen.js`, `HostPayoutDetailsScreen.js`, `HostPayoutBankScreen.js`, `HostPayoutReadyScreen.js` | gate in list-your-ride and `/profile/trips/payouts` · `components/GetPaidGate.tsx`, `GetPaidForm.tsx` | **broken** | App: `GET /v1/payouts/requirements`, `POST /v1/payouts/connect/setup` with `tosAccepted: true`, `businessType`, company fields. Web: `GET …/account-status`, `POST …/connect/setup` without those | `apps/api/src/payouts/custom-account.ts:87` throws 400 "Agree to the Stripe terms to finish." when `tosAccepted` is missing. Nothing in `apps/web/src` sends it (verified), so a new host cannot finish payout setup on the web today |
| Payouts dashboard | `PayoutsHomeScreen.js` | `/profile/trips/payouts` · `TripsPayoutsPage.tsx` | old design, partly works: one pending-balance card and a manage button; no arrival status, monthly chart, recent payouts, setup progress, returned-payout banner | App: `GET /v1/payouts/summary`. Web: summary + `connect/onboarding-link` | Web `PayoutsSummary` type ignores `availableAmount`, `months`, `payouts`, `paidThisYear`, `setupRows`, `failed`, `bank`, `schedule`, `statements` |
| Payout detail | `PayoutDetailScreen.js` | none | missing | App: `GET /v1/payouts/item/:payoutId` | |
| Settings (weekly Monday / daily, statements, GST) | `PayoutSettingsScreen.js` | none | missing | App: `POST /v1/payouts/schedule`, `POST /v1/payouts/gst`, `GET /v1/payouts/statements/:year/:month` | |
| Tax number | `PayoutTaxScreen.js` | none | missing | App: `POST /v1/payouts/identity-number`, `POST /v1/payouts/gst` | |
| Change bank | `HostPayoutBankScreen.js` (`changeBank`) | none | missing | App: `POST /v1/payouts/bank` | Server also replays failed payouts |
| Setup needed (requirements, ID upload) | `HostPayoutMoreScreen.js` | none | missing | App: `GET /v1/payouts/requirements`, `POST /v1/payouts/documents`, `POST /v1/payouts/identity-number` | Web falls back to Stripe's hosted link only |
| Returned payout | `PayoutsHomeScreen.js` (failed banner) | none | missing | App: `summary.failed`, `POST /v1/payouts/bank` | |
| Empty state | `PayoutEmptyStateScreen.js` | `/profile/trips/payouts?empty=1` | old design, works | summary `hasAccount === false` | |

### G. Account

| Feature | App screen(s) | Web route + page | Status | API (app) / web same? | Notes |
|---|---|---|---|---|---|
| Account hub / verification steps | `AccountManagementScreen.js`, `VerificationStepsScreen.js`, `components/LogoutSheet.js` | no hub; `/profile` redirects to `/profile/edit` · `SiteHeader.tsx`, `ProfileSidebar.tsx` | old design, partly works: no hub, no verification-steps sheet, no Help / Travel credit links, no notifications bell | `GET /v1/users/me`, `GET /v1/listings/mine` on both | |
| Public profile (host / guest) | `UserProfileScreen.js` | `/profile/overview` · `ProfileOverviewPage.tsx`; host blurb inline on `ListingDetailPage.tsx` | old design, partly works: no page for viewing another person; `hostReviews` is hard-coded `[]` (`ProfileOverviewPage.tsx:85-87`); no completed-trip count | App also uses `GET /v1/bookings?role=`. Web: no bookings call | |
| Personal info / edit profile | `EditProfileScreen.js`, `ChangeAddressScreen.js` | `/profile/edit` · `EditProfilePage.tsx` | old design, partly works: **remove-photo does nothing** (`EditProfilePage.tsx:105-119` clears local state only); names editable even when licence verified; DOB fields are UI-only (`AccountSettingsPage.tsx:121-125`); bio max 2000 vs app 500 | App: `DELETE /v1/users/me/avatar`. Web: missing (`api/users.ts`) | Name and address editing live on `AccountSettingsPage.tsx` |
| Contact information (email, phone, licence, address) | `ContactInformationScreen.js`, `LicenseVerificationPendingScreen.js`, `EmailVerificationScreen.js` | `/profile/contact-information` · `AccountSettingsPage.tsx`, `LicenseVerificationModal.tsx`, `/didit/callback`, `/verify-email` | old design, works | Same endpoints: `PATCH /v1/users/me`, `/v1/auth/start-email-verification`, `/v1/auth/verify-email`, `/v1/verification/didit/session`, `/abandon` | Unused `EmailVerificationModal.tsx` still calls the deprecated `finish-email-verification`. Web still lets the host type a raw licence number next to Didit (`AccountSettingsPage.tsx:119,190`) |
| Change email | `ChangeEmailScreen.js`, `EmailChangeSuccessScreen.js` | `AccountSettingsPage.tsx`, `/confirm-email-change` · `ConfirmEmailChangePage.tsx` | old design, works | Same: `POST /v1/auth/change-email`, `/confirm-email-change` | Confirm page redirects to `com.rentyourride.ios://…` |
| Change phone | `ChangePhoneNumberScreen.js`, `VerifyPhoneScreen.js`, `AddPhoneNumberScreen.js` | `AccountSettingsPage.tsx`, `PhoneVerificationModal.tsx` | old design, partly works: voice "Call me instead" is hard-coded disabled (`PhoneVerificationModal.tsx:333`) | App sends `channel`; web omits it (`api/users.ts:107-115`) | |
| Change password, Apple-only accounts | `ChangePasswordScreen.js`, `PasswordChangeSuccessScreen.js` | `AccountSettingsPage.tsx:210-231,372-422` | old design, partly works: no first-password flow for Apple / Google-only accounts, no "forgot your current password" link | App: `PATCH` and `POST /v1/users/me/password`. Web: `PATCH` only | Social-only people see current / new password fields that fail |
| Linked Apple / Google | `ContactInformationScreen.js` | `AccountSettingsPage.tsx:648-683` | **broken**: Google connect is disabled, Apple is absent, a dead Facebook row remains | App: `POST /v1/users/me/link/google`, `/link/apple`. Web: none | Facebook login no longer exists |
| Log out | `AuthContext.js`, `LogoutSheet.js` | `SiteHeader.tsx`, `AuthContext.tsx` | old design, works | App also removes the push token | No confirmation sheet on web |
| Delete account | `DeleteAccountScreen.js` | `AccountSettingsPage.tsx:719-901` | old design, works | Same: `GET /v1/users/me/deletion-eligibility`, `DELETE /v1/users/me` | Inline section with `window.confirm`; no travel-credit-loss note |
| Payments (cards, default, remove, can't remove) | `PaymentInformationScreen.js`, `AddPaymentMethodScreen.js`, `AddCardScreen.js` | `/profile/payment-information` · `PaymentInformationPage.tsx`, `AddPaymentMethodModal.tsx`, `EditPaymentMethodModal.tsx` | old design, partly works: no "can't remove / move the trip to another card" flow; raw errors (`EditPaymentMethodModal.tsx:91-99`); dead PayPal tab (`AddPaymentMethodModal.tsx:155-167`); no travel credit, receipts or declined badge | App adds `PATCH /v1/bookings/:id/payment-method`; web lacks it. Other `/v1/payments/*` calls match | PayPal was removed from the app |
| Travel credit | `TravelCreditScreen.js`, `BookingCheckoutScreen.js` | static balance in `ReferralsCreditsPage.tsx`; no checkout toggle in `CheckoutPage.tsx` | missing | App: `GET /v1/referrals` (`creditsBalance`, `ledger`), `useTravelCredit` on quote and booking. Web: `api/bookings.ts` never sends `useTravelCredit` | Guests can't see the ledger or apply credit at checkout |
| Invite friends (`/i/:code`) | `ReferralsCreditsScreen.js`, `YourInvitesScreen.js`, `CreditEarnedScreen.js` | `/profile/referrals-credits` · `ReferralsCreditsPage.tsx`; `/i/:code`, `/invite`, `/r/:code` · `ReferralLandingPage.tsx` | **broken**: `ReferralLandingPage.tsx:10` stores `ryr_referral_code` and sends people to `/signup?ref=…`, but `SignupPage.tsx` and `AuthContext.tsx` never call `applyReferralCode` (`api/referrals.ts:33` is imported nowhere), so invited guests never get the $25 | App: `GET /v1/referrals`, `POST /v1/referrals/apply-code`. Web: list only | `ReferralsCreditsPage.tsx:40-41` hard-codes `confirmed` and `pending` to `[]`; legacy "refer a host" split; no credit-earned celebration |
| Favourites | `FavouritesScreen.js` | `/profile/favourites` · `FavouritesPage.tsx` | old design, works | Same `/v1/favorites` calls | |
| Notifications inbox | `NotificationInboxScreen.js` | none | missing | App: `GET /v1/users/me/in-app-notifications`, `/unread-count`, `PATCH …/:id/read`, `POST …/read-all`. Web: none | No bell either |
| Notification settings | `NotificationsScreen.js` | `/profile/notifications` · `NotificationsPage.tsx` | old design, partly works: three channel switches only; missing the four topic switches (messages, hosting, reminders, news) and the locked "Trips and bookings" row | Same endpoints; web type omits the topic keys (`api/users.ts:3-7`) | |
| Help centre (home, this trip, accident or breakdown, topic, article, message us, sent) | `HelpScreen.js`, `HelpThisTripScreen.js`, `AccidentBreakdownScreen.js`, `HelpTopicScreen.js`, `HelpArticleScreen.js`, `MessageUsScreen.js`, `MessageSentScreen.js` | `/contact` · `ContactPage.tsx` (static `content/helpCenter.ts`, Crisp, mailto, tel) | missing as a help centre | App: `GET /v1/articles?category=help`, `POST /v1/bookings/:id/breakdown-hold`, `POST /v1/support/cases`, `POST /v1/support/photos`. Web: none | |
| Community guidelines | `CommunityGuidelinesScreen.js` | `/terms-conditions?section=host-guidelines`, `guest-guidelines` | old design, works | static copy | Copy still says owner / renter (section 5) |
| Host standards | `HostStandardsScreen.js` (legacy) | modal in `ListYourRidePage.tsx:2108-2165` | old design, works | none | |

### H. Marketing pages (vs `CONTENT.md`)

| Page | Web route + file | Status | Notes |
|---|---|---|---|
| About | `/about` · `AboutPage.tsx` | old design, works; not yet updated | Still "vehicle owners", "hail a driver" (`:41,72,104`). Missing "Built in Winnipeg, serving Manitoba and Saskatchewan" |
| How it works | `/how-it-works` · `HowItWorksPage.tsx` | old design, works; not yet updated | Five steps a side, not 4 + 4. Missing 10% trip fee, hosts keep 75%, 24 h free cancellation, phone-browser check-in. "On the app" copy at `:11,20` |
| Learn | `/learn` · `LearnPage.tsx` | old design, partly works | "5 steps" (`:18`), "24/7" (`:140`), no Help centre link, FAQ answers not updated |
| News and articles | `/news`, `/news/:slug` · `NewsPage.tsx`, `ArticlePage.tsx`, `content/newsUpdates.ts` | old design, works | Missing new-website, iPhone, smart pricing, invites and payouts items. "24/7" at `newsUpdates.ts:27` |
| Insurance | `/insurance` · `InsurancePage.tsx` | **broken** (contradicts the app) | 50% cancellation answer (`:49-51`), "up to five business days" (`:160-161`), host cancels free after 24 h (`:88`). Udrive numbers are right |
| FAQ | `/faq` redirects to `/insurance#faq` | **broken** | Hard-coded FAQs contradict the app; app reads `GET /v1/articles?category=help` |
| Terms and policies hub | `/terms-conditions?section=…` · `TermsConditionsPage.tsx` | old design, partly works | `?section=` deep links work for 10 sections. No `fees` section. "Drivers Acknowledgment" shows a placeholder (`:23-24,224-227`) |
| Contact | `/contact` · `ContactPage.tsx` | old design, partly works | No support-case form; "24/7" at `:229` |
| Download | `/download` · `DownloadPage.tsx` | old design, partly works | No QR code |
| Invite landing | `/i/:code` · `ReferralLandingPage.tsx` | **broken** | Copy is right ("$25 off your first trip"); the code is never applied (see G). The "Apple" button is a link to `/signup?ref=…`. Says "Rent a car from people in Winnipeg" |
| 404 | wildcard `*` in `App.tsx:199` | missing | Unknown URLs redirect to `/` |

## 2. Website-specific questions

### Apple and Google sign-in
- **Apple:** `auth/appleSignIn.ts` uses Apple's JS in popup mode with Services ID `com.rentyourride.web` (`VITE_APPLE_CLIENT_ID`). It posts the identity token to `POST /v1/auth/apple`. The redirect URI falls back to `window.location.origin` (`VITE_APPLE_REDIRECT_URI` is unset). The API verifies the token against `APPLE_CLIENT_ID` (`com.rentyourride.ios`) plus `APPLE_WEB_CLIENT_ID` (`com.rentyourride.web`), set in both deploy scripts (`deploy-prod-ec2.sh:104-105`).
- **Google:** `auth/googleSignIn.ts` uses Google Identity Services in popup mode and posts to `POST /v1/auth/google`. Production uses the `…toivedknrhgcqcnclosv2012ss5bftrv` client. The API accepts it, two other web clients and the iOS client (`deploy-prod-ec2.sh:101-102`).
- **Needs per domain (no code change):** every host that serves the site must be registered as a Domain and Return URL on the Apple Services ID, and as an Authorized JavaScript origin on the Google client. That covers `app.`, `www.` and the apex of rentyourride.ca, plus `.com` if it is served directly rather than redirected. Leave the Apple redirect URI unset.
- **Already needed:** the sign-up page doesn't send `acceptedTerms` (see A).

### Session and the domain change
- **Storage:** no cookies. Tokens live in `localStorage`: `ryr_web_access_token` (15 min), `ryr_web_refresh_token` (30 days, rotating), `ryr_web_user`. `apiFetch` sends a bearer token and refreshes on 401 (`api/http.ts`). Some state is in `sessionStorage` (`ryr.diditReturnPath`, `ryr_referral_code`, `ryr.pendingFavorite`, `ryr_payout_setup_complete`), and `ryr_notification_prefs` is in `localStorage`.
- **CORS:** `origin: true, credentials: true` (`apps/api/src/main.ts:24-27`), so no domain is blocked.
- **What moves with the domain:** storage is per origin, so everyone is logged out once on the new domain. Switching rentyourride.ca to the new site starts a new session for guests who used `app.`.
- **Email links** are built from `PUBLIC_WEB_ORIGIN` (default `https://www.rentyourride.ca`). Prod's deploy script hard-codes `https://app.rentyourride.ca` (`deploy-prod-ec2.sh:84`). Reset password, verify email, confirm email change, welcome and licence-approved links all use it (`notifications.service.ts:868, 1017, 1044, 1061-1066, 676-677`).
- **Other hard-coded hosts:** `payouts.service.ts:108-109, 190` use `bedev.rentyourride.ca`; `custom-account.ts:6` uses `https://rentyourride.ca`; the review email templates load an image from `app.rentyourride.ca` (`:249`). The app builds invite links on `rentyourride.ca/i/<code>` (`constants/publicWeb.js`), while the web builds `www.rentyourride.ca/invite?code=` (`api/referrals.ts:43`). The app's Terms and Privacy links point at `app.rentyourride.ca/terms-conditions` (`constants/legalLinks.js`).
- **Broken link today:** the welcome and licence-approved emails link to `/list-your-ride`, which the web doesn't route (only `/profile/list-your-ride`, `App.tsx:177`).

### Camera capture for check-in and return in phone browsers
- **Web today:** no `getUserMedia`. `CheckInConditionPhotos.tsx` uses two hidden file inputs (`capture="environment"` and a library picker) with static stencil images and one fixed 8-slot list for all four flows.
- **API contract:** see the contract in section C. The API enforces no count, order or metadata, only: image type, 10 MB, and "locked after signing or ending checkout".
- **Browser needs:** HTTPS; a user tap to start; `<video playsInline muted autoPlay>` for iOS Safari; `facingMode: {ideal: 'environment'}`; stop the tracks on leaving the step; fall back to the `capture="environment"` file input when permission is denied or the camera is unavailable.
- **Recommendation:** in W3, build the live viewfinder with the stencil overlay and `<canvas>` capture, with the file-input fallback. Use the app's lists (10 slots on guest check-in, 8 otherwise), and add fuel and odometer entry (`POST …/readings`), damage notes, and the desktop QR handoff. Scoping point: the API does not check slot order, so the order is a client rule.

### Live chat updates
Polling on both sides; see section D. Keep it for Stage 1: thread every 8 s, unread count every 20 s plus on tab focus. WebSockets or SSE only if typing indicators or instant delivery become a goal. Web Push is out of scope per the plan.

### Didit on the web
- **Web:** `LicenseVerificationModal.tsx` stores `ryr.diditReturnPath` (fixed to `/profile/contact-information`), calls `POST /v1/verification/didit/session` with `{callback: <origin>/didit/callback}`, and redirects the whole page. `DiditCallbackPage.tsx` reads `?status=`, calls `/abandon` when abandoned, refreshes `GET /v1/users/me`, and returns.
- **App:** the same session call without a callback, then the native Didit SDK in the app (`services/diditLicenseFlow.js`).
- **Gaps:**
  - `didit.service.ts:247-251` accepts callbacks only for localhost, `rentyourride.ca` and `*.rentyourride.ca`. `rentyourride.com` and `www.rentyourride.com` fall back to the backend URL.
  - Checkout shows only an error on `VERIFICATION_INCOMPLETE` (`CheckoutPage.tsx:522-526`) and never opens the licence sheet.
  - The return path is fixed, so W2 needs it parameterised to return to checkout.
- **Only Michael:** whitelist `https://<domain>/didit/callback` in the Didit console for each production domain, if callback validation is on. The webhook (`backend.rentyourride.ca/v1/webhooks/didit`) doesn't change.

### Stripe on the web
- **Today:** Card Elements (`CardElement`, or split number / expiry / CVC in `AddPaymentMethodModal.tsx`), not Payment Element. Cards are saved with `POST /v1/payments/setup-intent` and `stripe.confirmCardSetup` (3DS handled), then `/methods/added` and `/methods/default`. Checkout sends `paymentMethodId` to `POST /v1/bookings`; the API places a manual-capture, off-session hold (`payments.service.ts:424-483`).
- **Publishable key:** `VITE_STRIPE_PUBLISHABLE_KEY`; `scripts/assert-web-prod-env.sh` blocks a production deploy unless it is a `pk_live_` key from the environment or the git-ignored `.env.production.local`.
- **Travel credit:** the app loads `GET /v1/referrals`, shows a toggle, caps at `quote.travelCreditCap`, and sends `useTravelCredit` and `creditsToApply`. The web has none of this (`CheckoutPage.tsx`, `api/bookings.ts:55-69`).
- **Apple Pay / Google Pay:** off in the app (`constants/stripe.js:29-42`) and absent on the web. The API already has `POST /v1/payments/payment-intent` and accepts `stripePaymentIntentId` on `POST /v1/bookings`.
- **Gap:** an off-session hold on a card that needs 3DS has no client recovery step (`stripe.handleNextAction`).
- **Recommendation:** keep SetupIntent and Card Elements. Add travel credit in W2. Defer web Apple Pay / Google Pay (`ExpressCheckoutElement`, the domain-association file, and Stripe Payment Method Domains per domain) until after W2.

### Analytics
- **Web:** GA4 `G-EKWENXS894` in `index.html`, with page views on route change (`AnalyticsRouteTracker.tsx`). No funnel events and no consent gate.
- **App:** none.
- **Recommendation:** keep GA4 on all domains. Add funnel events as W1 and W2 ship (search, view listing, begin checkout, sign up, booking). Confirm with Michael whether consent is needed.

### SEO and pre-rendering
- **Today:** `PageMeta.tsx` sets title, description, Open Graph, canonical and JSON-LD on the client only. `scripts/deploy-web.sh` already writes `sitemap.xml` and, for each current listing, a static `dist/find-your-car/<id>/index.html` plus a 1200×630 OG image (`prerender-listing-meta.mjs`). Hosting is EC2 + nginx behind the ALB with `try_files … /index.html`, not S3 / CloudFront.
- **Missing:** marketing pages (`/how-it-works`, `/about`, `/insurance`, `/learn`, `/news`, `/contact`, `/download`, `/terms-conditions`, `/find-your-car`, `/invite`) and `/news/:slug` have no static HTML. A listing published between deploys has no OG tags until the next deploy.
- **Lightest option (about 1-2 days):** extend the same build script to write static HTML for the marketing routes and `/news/:slug`, and add a small API endpoint that returns listing meta HTML with an nginx fallback for ids not yet pre-rendered.
- **Heavier option (about 4-7 days):** Vike or React Router framework mode with Node SSR on EC2.

## 3. Shared code

**Keep:**
- All 20 `src/api/*` modules, `src/auth/*` (including the Apple and Google helpers and `MessagingUnreadContext`), and the `src/utils/*` helpers.
- `googleMaps.ts`, `PlacesAutocomplete.tsx`, `ListingsMap.tsx`, `ListingLocationMap.tsx`, `AddCardPanel.tsx`, `PageMeta.tsx`, `AnalyticsRouteTracker.tsx`, `CrispChat.tsx`.
- `/studio` and its components and CSS.

**Rebuild with the new tokens:** `SiteHeader`, `SiteFooter`, `PhoneMockup`, the payment, licence and phone modals, `CheckInConditionPhotos`, all of `pages/*`, and the 20 legacy CSS files in `src/styles/`.

**Token and component layer today:** none. There is no `src/components/ui/`, only scattered variables (`styles.css:1-4`, `auth.css:3-13`, `motion.css:4-7`). `theme.js` maps straight onto CSS variables, with a `prefers-color-scheme: dark` block (palette, light / dark semantic colours, fonts and type, radius, size, spacing, shadow, motion).

**Fonts:** `index.html:96-100` loads only Nunito 400 / 600 / 700 from Google. Carter One and Nunito 800 are not loaded, and `public/fonts/` is empty. The W1 spec calls for self-hosted `.woff2` files with `font-display: swap`.

**First components to build** (mirrors `components/ui` in the app):

| Component | Props | Mirrors |
|---|---|---|
| `Button` | `label` or `children`, `variant?: 'primary' \| 'dark' \| 'secondary' \| 'outline' \| 'danger' \| 'ghost' \| 'link'`, `size?: 'md' \| 'sm'`, `icon?`, `full?`, `loading?`, `disabled?`, `href?` / `to?`, `onClick?`, `type?`, `aria-label?` | `Button.js` |
| `IconButton` | `icon?: 'back' \| 'close' \| ReactNode`, `onClick?`, `aria-label`, `disabled?` | `IconButton.js` |
| `TextField` | `label`, `value`, `onChange`, `placeholder?`, `hint?`, `error?: boolean \| string`, `right?`, `type?`, `multiline?`, `passwordToggle?`, `disabled?`, `name?`, `autoComplete?` | `TextField.js` |
| `SiteHeader` / `PageHeader` | `afterLogo?`, `transparent?`; and `onBack?`, `icon?: 'back' \| 'close'`, `title?`, `right?` | `ScreenHeader.js` |
| `TitleBlock` | `title`, `subtitle?`, `align?: 'left' \| 'center'`, `size?: 'compact' \| 'large'` | `TitleBlock.js` |
| `BottomActions` | `children`, `stickyOnMobile?`, `className?` | `BottomActions.js` |
| `StateScreen` | `title`, `subtitle?`, `illustration`, `onBack?`, `hideBack?`, `backIcon?`, `children` | `ResultScreen.js` |
| `Dialog` (modal on desktop, drawer on phone) | `open`, `onClose`, `title?`, `titleInline?`, `dismissable?`, `onBack?`, `trailing?`, `children` | `Sheet.js` |
| `TabBar` (under 768 px) | `unreadCount?`, `onRequireAuth?` (reads route and auth) | `TabBar.js` |
| `Chip` | `label`, `selected?`, `onClick`, `icon?`, `aria-label?` | `Chip.js` |
| `Segmented` | `options: {key, label, count?}[]`, `value`, `onChange` | `Segmented.js` |
| `TermsCheckbox` | `checked`, `onChange`, `labelSize?: 14 \| 15`, `children?` | `TermsCheckbox.js` |
| `SwitchRow` | `icon?`, `title`, `detail?`, `checked`, `onChange`, `children?` | `SwitchRow.js` |
| `RideCard` | `listing`, `onClick?`, `href?`, `isFavorited?`, `onToggleFavorite?`, `bookingDates?`, `searchOrigin?`, `distanceKm?`, `size?: 'strip' \| 'full'` | `RideCard.js` |

## 4. Cutover readiness

Checked live today (read-only):
- `www.rentyourride.ca` and `app.rentyourride.ca` both resolve to the same ALB and return 200 with the new Vite app. Anyone can already open the site at `www.rentyourride.ca`.
- `www.rentyourride.com` resolves to the ALB and 301s to `https://rentyourride.ca/`.
- The apex `rentyourride.ca` and `rentyourride.com` still resolve to `3.14.198.135` (Wix). HTTPS to them timed out for the agent, and plain HTTP returns a 307 to `/group-videos`.

**Already set up:**
- ALB: HTTP to HTTPS redirect, certificates and host rules for `www.rentyourride.ca` and `www.rentyourride.com`, plus apex entries documented in `infra/cdk/README.md:52`.
- API: CORS open to any origin; Apple and Google production audiences; `publicWebOrigin()` defaulting to `https://www.rentyourride.ca`.
- Web build: `sitemap.xml`, `robots.txt`, per-listing pre-rendered meta, `scripts/assert-web-prod-env.sh`, GA4, and Crisp.

**Left to do (code and infra):**
1. Pick one canonical origin. The ALB redirects `.com` to the apex `rentyourride.ca`, while the web (`PageMeta.tsx:3`) and API (`publicWebOrigin`) default to `www.rentyourride.ca`.
2. Change `PUBLIC_WEB_ORIGIN` in `deploy-prod-ec2.sh:84` from `https://app.rentyourride.ca` to the canonical origin.
3. Replace `bedev.rentyourride.ca` in `payouts.service.ts:108-109, 190`, and move the review email template image off `app.rentyourride.ca`.
4. Add a `/list-your-ride` to `/profile/list-your-ride` redirect in `App.tsx`.
5. Allow `rentyourride.com` in `DiditService.resolveCallbackUrl` if it is ever served directly.
6. Add 301 redirects for old Wix pages and blog posts. None exist in nginx (`infra/cdk/shared/constants.ts:38-57`), the ALB or `App.tsx`. This needs the list of old Wix URLs.
7. Verify the ALB 443 certificate names and listener rules for the apex `.ca` and `.com`; set up `app.rentyourride.ca/*` to canonical 301s that keep path and query (the app's Terms and Privacy links depend on it); reconcile CDK drift (`infra/cdk/README.md:49-56`) before any `cdk deploy`.
8. Make sure `apps/web/.env.production.local` holds the `pk_live_` key (`WEB_DEPLOY.md:30-35`).

**Only Michael can do:**
- **Registrar (GoDaddy):** move the apex `rentyourride.ca` and `.com` off `3.14.198.135` to the ALB or forwarding, and check the `www` CNAMEs.
- **Wix:** export the old page and blog URLs for the 301 map; disconnect Wix hosting after cutover.
- **Apple Developer:** add each domain and return URL to the `com.rentyourride.web` Services ID.
- **Google Cloud Console:** add each origin to the web OAuth client's authorised JavaScript origins, and to the Maps JavaScript key's HTTP referrers.
- **Didit console (`business.didit.me`):** whitelist `https://<domain>/didit/callback` for each domain.
- **Stripe:** confirm live-mode settings and the `pk_live_` key; register Payment Method Domains only if web Apple Pay / Google Pay is added.
- **Google Search Console and GA4:** verify the `.ca` properties and submit `sitemap.xml`.
- **Crisp:** check allowed-domain settings.

## 5. Content (CONTENT.md)

### The 17 policy updates

| # | Update | File + section it touches | Old copy contradicts the app? |
|---|---|---|---|
| 1 | Late returns | `content/additionalUsagePolicyContent.ts:19-23`; `pages/TermsConditionsPage.tsx:70-74` (clause 1) | Yes. `:22` says "$20 late return fee plus the cost of the additional hours" |
| 2 | Cleaning, smoking, pets | `content/vehicleCleaningPolicyContent.ts:23-38, 52-74` | Yes. $50 / $100 / $150 levels (`:25,31,37,68-70`) and a $50 smoke-disclosure fee (`:54,71`) |
| 3 | Fuel | no section in `additionalUsagePolicyContent.ts`; mentioned in `outOfAppPolicyContent.ts:24`, `helpCenter.ts:80,125,150`, `HowItWorksPage.tsx:11,20`, `communityGuidelinesContent.ts:98` | Yes. Missing the refuel rule; several places say "full tank" |
| 4 | Kilometres | `TermsConditionsPage.tsx:103-107` (clause 7); `outOfAppPolicyContent.ts:26`; `helpCenter.ts:150`; `InsurancePage.tsx:174-175` | Yes (incomplete). No odometer-photo basis, host choice, $0.25 default or unlimited exemption |
| 5 | Improper return | `outOfAppPolicyContent.ts:27` | Yes (rule missing) |
| 6 | Tickets and tolls | `drivingParkingTicketsPolicyContent.ts:6-9`; `outOfAppPolicyContent.ts:35-38, 44-47` | Yes. "Reimbursement tool" and a 72-hour dispute window (`:8`); no $10 fee |
| 7 | Processing fee | `termsOfServiceContent.ts:161` (5.4) | Yes (incomplete). No 10% rate |
| 8 | Fees | `termsOfServiceContent.ts:143-168` (section 5); `helpCenter.ts:183-195`; `InsurancePage.tsx:116-140` | Yes. "Only one fee" of 10% of the total trip price; no 25% host fee; fees "non-refundable" in 5.3 |
| 9 | Payouts | `InsurancePage.tsx:156-164`; `helpCenter.ts:165-171`; `termsOfServiceContent.ts:452-456` (12.12); `HomePage.tsx:486-487` | Yes. "Up to five business days", "1-2 business days", "a couple days" |
| 10 | Taxes | `helpCenter.ts:154-161`; `InsurancePage.tsx:180-187`; `termsOfServiceContent.ts:545-549` (13.2) | Yes (outdated). No CRA summary or SIN / GST entry |
| 11 | Booking times | `bookingTimeRulesContent.ts:5-58` | Yes. Only Instant, 12 h, 1 d, 2 d; instant book mixed with notice; fixed 1 h gap (`:56`) |
| 12 | Cancellation | `cancelationPolicyContent.ts:17-23`; `termsOfServiceContent.ts:326-340` (9.2-9.4); `InsurancePage.tsx:40-101`; `helpCenter.ts:230-272` | Mixed. The policy file and Terms 9.2 match; it lacks the extension-hold line and host rules. `InsurancePage.tsx:49-51` still says 50%, and hosts can cancel free after 24 h (`:88`, `helpCenter.ts:265`) |
| 13 | Travel credit and invites | no section in `TermsConditionsPage.tsx`; legacy split in `ReferralsCreditsPage.tsx` | Missing entirely |
| 14 | Reviews | `termsOfServiceContent.ts:351-378` (section 10) | Missing the 14-day rule |
| 15 | Payments outside the app | `outOfAppPolicyContent.ts:10-48` | Yes. Duplicate "Deposits" (`:17,25`), "Paypal" (`:12`), "reimbursement tool" (`:37,46`) |
| 16 | Licence verification | `helpCenter.ts:285-292`; `bookingTimeRulesContent.ts:91-95`; `termsOfServiceContent.ts:419` (12.5) | Incomplete. Cardholder-name rule is there; Didit is not mentioned |
| 17 | Privacy policy | `privacyPolicyContent.ts:120-124, 150-159, 206-221, 241-257` | Yes. Lists "Facebook or Google" (no Apple); no Didit, Stripe, CRA, or camera / location-on-demand |

### Contradictions not covered by the 17 items
- **Cancellation:** `InsurancePage.tsx:49-51` (50% refund); `InsurancePage.tsx:88-91` and `helpCenter.ts:266` (hosts cancel free after 24 h).
- **"24/7" support:** `CheckoutPage.tsx:53`, `ContactPage.tsx:229`, `LearnPage.tsx:140`, `newsUpdates.ts:27`. (`appStoreReviews.ts:13` is a user quote.)
- **Security deposits (the app charges none):** `termsOfServiceContent.ts:161, 269, 291`.
- **PayPal and Facebook:** `AddPaymentMethodModal.tsx:160-166` (PayPal tab); `termsOfServiceContent.ts:75` (Facebook), `:414` (PayPal); `AccountSettingsPage.tsx:654` (Facebook row).
- **Renter, owner, driver, customer wording (should be guest / host):**
  - `termsOfServiceContent.ts:178, 338, 449, 547, 769` ("Renter", "Owner"); `:234, 239, 284` ("approved drivers").
  - `TermsConditionsPage.tsx:77, 112, 148, 185, 188`; "Additional Driver" at `:87, 117, 122, 158`, which the app doesn't support.
  - `communityGuidelinesContent.ts:13, 155, 190, 199`.
  - `vehicleCleaningPolicyContent.ts:12, 45, 54`.
  - `drivingParkingTicketsPolicyContent.ts:42, 51`.
  - `damagePolicyContent.ts:15`.
  - `privacyPolicyContent.ts:73, 77, 127, 173`.
  - `InsurancePage.tsx:56, 109, 125`.
  - `AboutPage.tsx:41, 72, 104, 105`.
  - `HowItWorksPage.tsx:110, 116-118, 123`.
  - `HomePage.tsx:524`.
  - `ListYourRidePage.tsx:173`.
- **Homepage claims not in CONTENT.md:**
  - `HomePage.tsx:371` ("Canada's next peer to peer…", which CONTENT.md removes).
  - `:461` ("under 5 minutes"; CONTENT.md says about 15 min).
  - `:472` ("over 24,000 new users").
  - `:485` ("average host earns up to $600 a month").
  - `:564` ("up to 35% less").
  - `LearnPage.tsx:18` and `helpCenter.ts:74,120` ("five steps").
- **"Car" and Winnipeg-only copy:** `ReferralLandingPage.tsx:40`; `ReferralsCreditsPage.tsx:193, 335` (also "up to ($25)"); `ListingDetailPage.tsx:699` ("save this car"); `InsurancePage.tsx:183, 191` and `helpCenter.ts:159`.
- **Booking and timing:**
  - `ListYourRidePage.tsx:67-75` offers Instant booking, 3 / 6 / 12 hours, 1 / 2 / 3 days; the app has Right away, 30 min, 1 h, 3 h, 12 h, 1 d, 2 d.
  - `communityGuidelinesContent.ts:199` says payment isn't taken until the day of the trip; the app charges at acceptance.
  - `HowItWorksPage.tsx:11,19,20` and `helpCenter.ts:80,125,279` say check-in is "on the app" only.
  - `TermsConditionsPage.tsx:77` and `communityGuidelinesContent.ts:135,240` refer to a paper "Schedule A".
  - `TripsPayoutsPage.tsx:184-187` says payouts go out "after check-in completes"; the app pays the day after the trip ends.
  - `privacyPolicyContent.ts:7` names "Mobi Ride Share Ltd." while the footer and terms say "RentYourRide Ltd.".
  - `TermsConditionsPage.tsx:188` has a "within 24 hours of the return time" clause that ignores the late-return rules.

## 6. Risks and decisions

**Breaks things people use today (fix on `main`, not part of the redesign):**
1. **Payout setup fails on the web.** `GetPaidForm.tsx` never sends `tosAccepted` (and no `businessType`), so a new host cannot finish setup. Verified in the API code.
2. **Invite codes are never applied.** `applyReferralCode` is imported nowhere, so guests who sign up from an invite on the web don't get the $25.
3. **Sign-up doesn't send `acceptedTerms: true`** and has no terms checkbox. The API reads it, so check what happens to web sign-ups today (the sign-up spec at `W1-get-started/SPEC.md:83` already notes it).
4. **Checkout can say "Booking confirmed" for a request.** `CheckoutPage.tsx:506`: any instant-book ride is treated as confirmed, even when the booking is `awaiting_verification`.
5. **Search filters:** features, make, model, year, colour, transmission, fuel, km and delivery are on the page and do nothing. Search also ignores the chosen dates.
6. **Insurance and FAQ pages state the old 50% cancellation refund**, "five business days" for payouts, and free host cancellation after 24 hours. They contradict the app and the agreement.
7. **Emails link to `/list-your-ride`**, which isn't a route.
8. **Remove profile photo and linked Google / Apple accounts don't work.**
9. **Trips list hides saved requests** (`awaiting_verification`).

**Blocks the plan or needs a decision from Michael:**
1. **Canonical domain:** apex `rentyourride.ca` or `www.rentyourride.ca`? The ALB and the code disagree today.
2. **Wix URL list:** needed for the 301 map before the switch.
3. **Crisp:** keep it? If yes, drop "24/7" unless the chat is staffed around the clock.
4. **Consent for analytics:** is a consent banner needed?
5. **Apple Pay / Google Pay on the web:** now or later?
6. **Check-in contract:** the API accepts any photo count and order. Should the API enforce the 8 / 10 slots, or stay a client rule? Today the web and the app can disagree.
7. **Hosting wizard timing:** W5 depends on smart pricing, the new hours and notice fields, and `PUT /blocked-days`. The web's old wizard drops the hours it collects, and sends delivery without a radius.
8. **Payout setup on the web (W5):** it needs the full Stripe Custom flow (requirements, documents, tax number, bank change, schedule, statements). It is a larger build than the other W5 pages.
9. **"Terms 5 / fees" legal review:** 17 policy edits touch the Terms. Does anything need a lawyer's read before it ships?
10. **Company name:** the privacy policy says "Mobi Ride Share Ltd.", the footer and terms say "RentYourRide Ltd.".
