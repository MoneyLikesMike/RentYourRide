## Cursor prompts: Section 4, Hosting

Run these after Section 3 is finished (branch `redesign/section-3-trips`). Start a new branch `redesign/section-4-hosting` from it. Paste the prompts **in order**, and check each one on the simulator (light and dark) against `04-hosting/reference-png/` before the next. Write anything that can't match in `04-hosting/BUILD-NOTES.md`.

**Prompt 4-0: review first (no code)**
```
Read design/redesign/04-hosting/ (SPEC.md, every PNG in reference-png/, the HTML pages in screens/, the illustrations and p4_art.py, assets/) and design/redesign/FOR-CLAUDE.md.
Then read the current code: screens/ListingsScreen.js, EditYourRideScreen.js, ListRideLanding1Screen.js, ListRideLanding2Screen.js, ListRideLanding3Screen.js, ScanVINScreen.js, TypeVINScreen.js, WhereIsMyVINScreen.js, VINAlreadyExistsScreen.js, TellUsAboutYourRideScreen1.js, VehicleTypesModal.js, ShowOffYourRideScreen.js, PhotoShootScreen.js (HOST_PHOTO_STEPS), PhotoManagementScreen.js, DescribeYourRideScreen.js, PricingLandingScreen.js, PricingSetupScreen.js, ExtrasLandingScreen.js, ExtrasSetupScreen.js, AvailabilityLandingScreen.js, AvailabilitySetupScreen.js, CalendarScreen.js, GetPaidLandingScreen.js, GetPaidStep1Screen.js, GetPaidStep2Screen.js, GetPaidStep3Screen.js, PayoutsDashboardScreen.js, PayoutEmptyStateScreen.js, ReadyToStartEarningScreen.js, HostGuestReviewScreen.js, HostBookingDetailsScreen.js (extension approval), RentalManagerScreen.js (host request rows), VehicleDetailScreen.js (for Preview), ShareLinkModal.js, navigation/AppNavigator.js, and in apps/api: entities/listing.entity.ts, listings/* (host-listings.controller.ts, listings.service.ts, public-listing.dto.ts, vin-decode.service.ts, approximate-location.ts), payouts/* (payouts.service.ts, payout-setup.dto.ts), bookings/booking-time.ts, host-reply-time.ts, booking-date-ranges.ts, extension-quote.ts, host-earnings.ts, bookings.service.ts (accept / decline / extension approve).
Do NOT write code yet. Reply with:
1. A plan: files to create or change, in order.
2. Where every listing setting lives today (columns, extras jsonb, vehicleData, availability) and how SPEC Backend change 1 maps onto it without breaking existing listings and old app builds.
3. How availability is checked today (search, checkout, extensions) and where the one rules function in Backend change 3 should go.
4. What the Express → Custom Stripe change (Backend change 7) touches, what happens to hosts who already have an Express account, and anything Stripe will still require that the form in 13a–13b doesn't collect.
5. Anything in the spec that conflicts with the current code, API or navigation (notifications and deep links into the old host screens included), and anything unclear or missing.
6. Packages to add and native rebuild steps.
```

**Prompt 4-1: shared pieces + scenes**
```
Build the shared pieces in 04-hosting/SPEC.md "Shared building blocks": components/ui/HostStepHeader.js, SwitchRow.js, MoneyField.js, ChoiceChips.js, ExplainBox.js, EarnLine.js, GuestCard.js and MonthCalendar.js (full and small, with booked bars, week-edge rounding, the two trip shades, the same-day turnover split day, blocked hatching and prices). Then the seven new scenes in SPEC section 16 as components/illustrations/*Art.js (EarnArt with a live amount, VinScanArt, SmartPriceArt with agency labels passed in, RequestAcceptedArt, RequestDeclinedArt, PayoutsReadyArt, ListingLiveArt), the same way as the Section 3 art (react-native-svg + Reanimated), following illustrations/*.html and the timings in p4_art.py S4_CSS. Reduce Motion shows the finished frame with no confetti. Add everything to the dev UI kit screen in light and dark. Don't restyle any screen yet.
```

**Prompt 4-2: Listing API**
```
Build SPEC Backend changes 1, 3, 6, 8 and 9 in apps/api: the new listing fields (migration with safe defaults), the host DTOs, the one availability rules function (hours, notice, turnover, trip length, blocked days, booked trips) used by search, checkout, extensions and the calendar, the calendar and blocked-days endpoints, the muted listing video upload, and the draft preview endpoint. Tests for every case listed under Backend change 3. Deploy to bedev only and tell me the endpoints and the migration name.
```

**Prompt 4-3: List your ride, steps 1–3**
```
Build the landing (SPEC 5) replacing ListRideLanding1–3 with one screen and the EarnArt estimator. Then steps 1–3 with HostStepHeader and Save and exit (draft saved with draftStep): 6a VIN (scan / type / look up / found, keep WhereIsMyVIN and VINAlreadyExists as the link and error state), 6b details (same fields as TellUsAboutYourRideScreen1), 7 photos and video (six guided slots in the new order front, back, driver side, passenger side, front interior, back interior with the stencils, unlimited camera-roll extras, a muted video up to 30 s, drag to reorder, first = cover), 8 describe (description, the 12 features with the old keys and icons, check-in and check-out instructions). Use the existing listing create / update calls plus the new fields.
```

**Prompt 4-4: Smart pricing**
```
Build SPEC Backend change 2: the RateSource interface with the comparable-listings fallback (no provider yet), the suggest endpoint, the daily pricing job, per-day prices, and weekly / monthly discounts that follow it; use per-day prices in checkout, extensions and the calendar. Never return agency names. Tests for min / max clamping, 5 / 10 / 15%, and the discounts. Deploy to bedev only. Then build step 4 Price (SPEC 9a, smart pricing on and off) and Smart pricing — how it works (9b) with SmartPriceArt (labels Agency A / B / C).
```

**Prompt 4-5: Steps 5–7 and the calendar**
```
Build step 5 Extras and delivery (SPEC 10: delivery both ways with radius, prepaid fuel, unlimited km, prepaid cleaning, each with its explanation and price), step 6 Hours and availability (SPEC 11a: Open 24 hours / Set hours / By day, notice incl. Right away, time between trips, trip length, the small calendar), the Calendar (11b) replacing CalendarScreen for hosts with tap-to-block, and the day sheet (11c) with the same-day turnover timeline. Then step 7 How guests book (SPEC 12) with the agreement line. Wire everything to the 4-2 endpoints and check on bedev that search and checkout respect the hours, notice and turnover.
```

**Prompt 4-6: Get paid (Stripe Custom)**
```
Build SPEC Backend change 7: Custom connected accounts with the 13a–13b fields, business_profile (MCC 7512, product description), tos_acceptance recorded from the checkbox (date, IP), the bank as external account, the requirements endpoint, ID document upload, and the account.updated webhook that refreshes requirements and sends a push. Keep existing Express accounts working. Tests with a mocked Stripe client for individual and company payloads. Deploy to bedev only (Stripe test mode). Then build 13a Your details, 13b Bank account, 13c Payouts are set up (PayoutsReadyArt) and 13d Stripe needs one more thing, replacing GetPaidLanding and GetPaidStep1–3. Show the Your rides payout banner from the requirements endpoint.
```

**Prompt 4-7: Requests, extensions, reviews, preview, manage**
```
Build Your rides (SPEC 1) replacing the hosting hub; the booking request (2a, with Backend changes 4 and 5: replyDeadline and the decline reason) with Request accepted (2b, RequestAcceptedArt), the Decline sheet (2c) and Request declined (2d, RequestDeclinedArt → calendar); the host Extension request (3a) and Extension approved (3b); Review the guest (4a, same tags and API as HostGuestReviewScreen) and Review sent (4b); Preview your listing (14a, VehicleDetailScreen layout with the draft, Preview pill, Edit links, Publish), the existing Verify step (14b), You're live (14c, ListingLiveArt); and Manage a ride (15) replacing EditYourRideScreen, with Snooze (snoozedUntil), stats, edit mode for each step, and Remove listing. Point the Trips host rows, notifications and deep links at the new screens.
```

**Prompt 4-8: QA pass**
```
Go through every Section 4 screen on the simulator in light and dark, accessibility-large text and Reduce Motion, on bedev with Stripe test mode: list a new ride end to end (VIN → 6 photos + 2 extras + a video → describe → smart price → extras with delivery → 24 h hours, 30 min notice, 2 h between trips → instant book → Stripe Custom account with Stripe's Canadian test bank: transit 11000, institution 000, account 000123456789 → preview → publish → live), then edit it from Manage a ride, snooze and un-snooze it, block days on the calendar. As a guest, book it twice so the second pickup is the same day as the first return (check the 2-hour buffer is enforced and the turnover day shows on the calendar), and try a booking that starts in 15 minutes with Right away notice. Switch to approve-requests: send a request, check the countdown and the earnings breakdown, decline one with a reason, accept one, approve an extension, review the guest. Trigger a Stripe requirement in test mode and finish it on 13d. Compare with 04-hosting/reference-png and write what differs, and each scene's timings, in 04-hosting/BUILD-NOTES.md. Cancel the test bookings and unpublish the test listing when you're done.
```
