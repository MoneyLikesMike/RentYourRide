# Rent Your Ride — redesign handoff

Designs come from the claude.ai design canvas "Rent Your Ride — Redesign Concepts". We implement them **one section at a time**.

Claude’s flow and visuals in this folder are what get built. Cursor implements them. `FOR-CLAUDE.md` is how the current app is wired, so a new screen can keep the existing sign-in, payments, and navigation.

```
design/redesign/
  README.md            ← you are here (how to use + Cursor prompts)
  FOR-CLAUDE.md        ← how the app is built, and how Claude and Cursor work together
  theme.js             ← colours, fonts, sizes, motion (light + dark): copy to constants/theme.js
  04-hosting/          ← Section 4: Your rides, booking request + accept/decline, host extension + review, list your ride in 8 steps (VIN, photos + muted video, describe, smart pricing, extras + delivery, hours + calendar with same-day turnovers, how guests book, Stripe Custom payouts), preview, live, manage a ride, animated scenes (SPEC.md, reference-png/, screens/, illustrations/, assets/, PROMPTS.md)
  03-trips/            ← Section 3: Trips tab, check-in photos, agreement, trip in progress, extend, return, trip complete, review, host return inspection + after-trip charges, guest charges, animated scenes (SPEC.md, reference-png/, screens/, illustrations/, assets/, PROMPTS.md)
  02-find-and-book/    ← Section 2: Home, Where to?, Dates, Results, Filters, Listing, Review and request, Verify sheet, Request sent / saved, You're booked (SPEC.md, reference-png/, screens/, illustrations/, assets/, PROMPTS.md)
  01-get-started/      ← Section 1: Welcome, Create account, Log in, Verify phone, Forgot/reset password, terms sheet, guest sign-up sheet
    SPEC.md            ← screen-by-screen spec, flow changes, open questions
    reference-png/     ← exact renders (390×844 @2x), incl. ticked/unticked checkbox states
    screens/*.html     ← live design pages: open in a browser, inspect for exact values, click through
    illustrations/     ← animated SVGs for the result screens (port with react-native-svg + Reanimated)
    road-scene/        ← animated road (web reference code + React Native/Skia porting guide)
    assets/            ← white logo used on Welcome
```

## Ground rules (also in `.cursor/rules/ryr-redesign.mdc`)
- **Looks** come from this folder. **Behaviour and data** stay as they are (existing APIs, auth context, validation, deep links), except where a SPEC says the flow changes.
- Tokens only (`constants/theme.js`). No hard-coded colours or fonts in redesigned screens.
- Every button is a capsule. Teal `#3AAFA9` buttons with white labels. Yellow only for highlights.
- Wording: renters are **guests**, owners are **hosts**, and vehicles are **rides** in copy ("List your ride", "Earn with your ride", "Your rides"). Plain "car" is fine for the physical object (e.g. "Car features", "Walk around the car").
- Day and night via `useThemeColors()`. Respect Reduce Motion.
- One screen per PR-sized step; check it against the reference PNG before moving on.

---

## Cursor prompts: Section 1, Get started

Paste these into Cursor **in order**. Wait for each to finish and check it on the simulator before the next.

**Prompt 0: review first (no code)**
```
Read design/redesign/README.md, design/redesign/theme.js and everything in design/redesign/01-get-started/ (SPEC.md, the reference PNGs, the HTML screens, the illustration SVGs and road-scene/ROAD_SCENE.md).
Then read the current code for those screens: screens/WelcomeScreen.js, AuthScreen.js, SignUpScreen.js, LoginScreen.js, AddPhoneNumberScreen.js, PhoneVerificationScreen.js, ForgotPasswordScreen.js, ResetPasswordScreen.js, PasswordChangeSuccessScreen.js, TermsAndConditionsScreen.js, components/SocialAuthButtons.js, navigation/AppNavigator.js, App.js.
Do NOT write code yet. Reply with:
1. A plan: which files you will create or change, in what order.
2. Anything in the spec that conflicts with the current code, APIs or navigation.
3. Anything unclear or missing in the spec (Michael's decisions are at the end of SPEC.md).
4. Packages you need to add (expect @shopify/react-native-skia, react-native-reanimated, @expo-google-fonts/carter-one) and any native rebuild steps.
```

**Prompt 1: foundation**
```
Implement the foundation for the redesign per design/redesign/README.md and 01-get-started/SPEC.md ("Shared building blocks"):
- Copy design/redesign/theme.js to constants/theme.js.
- Load fonts in App.js: CarterOne_400Regular and Nunito_800ExtraBold in addition to the existing Nunito weights.
- Create components/ui/: Button, TextField, IconButton, ScreenHeader, TitleBlock, BottomActions, ResultScreen, plus a useRiseIn entrance-animation hook that respects Reduce Motion.
Tokens only. Don't change any screens yet. Show me a quick test screen I can open in dev with every component in both light and dark.
```

**Prompt 1b: API changes**
```
Implement "Backend changes (apps/api)" in design/redesign/01-get-started/SPEC.md: terms_accepted_at + terms_version (register requires acceptedTerms: true; new accept-terms endpoint for Apple/Google users; backfill existing users), onboarding_completed_at (set when sign-up phone verification succeeds; backfill existing users), both returned on the current-user payload, and a voice channel for phone codes using SendVoiceMessageCommand from the existing AWS End User Messaging SDK (env var for the voice-capable number; expose whether voice is configured). Add migrations and tests. Deploy to bedev only.
```

**Prompt 2: road scene**
```
Build components/RoadScene.js with @shopify/react-native-skia exactly per design/redesign/01-get-started/road-scene/ROAD_SCENE.md, matching roadScene.web.js (same maths, colours, speeds): sky with sun and clouds (day) or moon and stars (night), hills, scrolling road and dashes, a car parked in place with spinning wheels, tap-to-hop. Pause when unfocused, a still frame for Reduce Motion. Compare it side by side with design/redesign/01-get-started/screens/01-welcome.html.
```

**Prompt 3: Welcome**
```
Rebuild screens/WelcomeScreen.js per SPEC.md section 1 and reference-png/01-welcome.png, using RoadScene and the components from Prompt 1. Keep the launch video before it and the existing Apple/Google sign-in logic. Wire the buttons as the SPEC's flow says.
```

**Prompt 4: Create account + Log in**
```
Rebuild Create account (SPEC section 2), the Agree-to-terms sheet for new Apple/Google users (2b) and Log in (3). Keep the AuthScreen route but render only the screen for route.params.tab (no tab toggle). Keep existing signUp/login logic and validation. Add the required terms checkbox (Continue / Agree and continue disabled until ticked; links to the website Terms of Service and Privacy Policy) and record acceptance; after signUp, or after the sheet for new social users, go to the new Verify phone step instead of TermsAndConditionsScreen. Password rule stays 8+ characters (one live check). Remove Remember me from Log in and use system password autofill. Cancel on the terms sheet logs out. Add the "Finishing sign-up after a restart" gate from the SPEC. Match reference-png/02, 02b (ticked and unticked) and 03 exactly, including the side-by-side first and last name fields and the capsule Apple/Google buttons.
```

**Prompt 5: Verify phone**
```
Build the one-screen Verify phone flow (SPEC section 4, reference-png/04a and 04b, interactive screens/04-verify-phone.html), reusing the logic from AddPhoneNumberScreen and PhoneVerificationScreen (country/E.164, startPhoneVerification, verify, resend, SMS autofill, auto-submit at 6 digits). Include the how-it-works SMS animation, the resend countdown, the wrong-code shake state, and the routing: sign-up → Home; from Contact information → back. Keep Contact information working.
```

**Prompt 5b: Guest mode**
```
Implement guest mode per SPEC section 10: "Explore rides first" opens Home with no account; guests can search and view listings. Account-only actions (reserve, favourite, message host, list your ride, and the Trips/Messages/Profile tabs) open the "Create an account" sheet (reference-png/10). Store the pending intent and return the user to it after they sign up or log in. Hide account-only cards for guests. Make sure no screen crashes or calls an authenticated API without a user.
```

**Prompt 6: Forgot / reset password**
```
Rebuild Forgot password, Reset link sent, Set a new password, Reset link expired and Password changed (SPEC sections 5–9). Port the three illustrations in 01-get-started/illustrations/ with react-native-svg + Reanimated (same shapes, colours, timings; final frame for Reduce Motion). Keep forgotPassword/resetPassword and the reset deep link. Expired or missing token → Reset link expired.
```

**Prompt 7: QA**
```
Go through every screen in Section 1 on the simulator in light and dark, at large Dynamic Type, with Reduce Motion on and off. Compare each to its reference PNG and list any differences. Test: new email sign-up end to end (Continue stays disabled until the terms box is ticked), Apple and Google (new users get the terms sheet; returning users don't), guest browsing → reserve → sign up → back on the listing, "Call me instead", login with wrong password, forgot → email link → reset → log in, expired reset link, wrong SMS code, resend. Fix what you find, then summarise.
```

---

## Cursor prompts: Section 2, Find & book a ride

Run these after Section 1 is finished. Paste them **in order**, and check each on the simulator (light and dark) against `02-find-and-book/reference-png/` before the next. Write anything that can't match in `02-find-and-book/BUILD-NOTES.md`.

**Prompt 2-0: review first (no code)**
```
Read design/redesign/02-find-and-book/ (SPEC.md, every PNG in reference-png/, the HTML pages in screens/, the three illustrations) and design/redesign/FOR-CLAUDE.md.
Then read the current code: screens/HomeScreen.js, CalendarScreen.js, SearchResultsScreen.js, EmptyVehicleSearchScreen.js, VehicleDetailScreen.js, ListingPhotoGalleryScreen.js, BookingCheckoutScreen.js, BookingRequestConfirmationScreen.js, VerificationStepsScreen.js, LicenseVerificationScreen.js, LicenseVerificationPendingScreen.js, components/ListingCard.js, utils/listingCardMeta.js, utils/listingRating.js, utils/verificationGates.js, navigation/AppNavigator.js, navigation/SharedBrowseScreens.js, and in apps/api the booking submit flow and the Didit verification webhook (for Request saved, which Michael approved).
Do NOT write code yet. Reply with:
1. A plan: files to create or change, in order.
2. Anything in the spec that conflicts with the current code, API or navigation.
3. Anything unclear or missing (Michael's open decisions are at the end of SPEC.md).
4. Packages to add and native rebuild steps.
```

**Prompt 2-1: shared pieces**
```
Build the shared pieces in SPEC.md "Shared building blocks": components/ui/TabBar.js (wire it into MainTabs for the four tabs, route names unchanged), components/ui/RideCard.js (new look for ListingCard, keep its data helpers and favourites), components/ui/Sheet.js, components/ui/Chip.js and components/ui/InstantBolt.js. Add them to the dev UI kit screen in light and dark. Don't restyle any screen yet.
```

**Prompt 2-2: Home + Where to?**
```
Restyle screens/HomeScreen.js per SPEC section 1 (reference-png/01-home.png and 01-home-dark.png): RoadScene header, "Where to?" pill, category chips filtering the strips, "Get verified now" card, the three discovery strips with RideCard, the Earn card, TabBar. Then build the Where to? screen (section 1b, 01b-where-to.png) using the existing GooglePlacesAutocompleteField and current-location logic, with recent searches kept on the device. Keep the existing data loading, empty state and navigation.
```

**Prompt 2-3: Dates, Results, Filters**
```
Rebuild the booking mode of CalendarScreen as the Dates sheet (SPEC section 2, 02-dates.png); leave the host availability mode alone. Restyle SearchResultsScreen (section 3, 03-results*.png) with RideCards and the quick chips, and the Map button. Build the Results map view (section 3b, 03b/03c PNGs, screens/03b-results-map.html) with the existing react-native-maps: price pins at each ride's approximate location, selected pin + floating ride card (swipe to move between rides), List button, my-location button, Search this area. Restyle EmptyVehicleSearchScreen as City not served (answers item 3, 03d/03e PNGs, screens/03d-city-not-served.html) with "Bring Rent Your Ride to [city]"; build SPEC backend change 3 (POST /v1/city-requests) in apps/api with tests, deploy to bedev only, and fall back to the existing support mail-to if the request fails. Rebuild the filters modal as the Filters sheet (section 4, 04-filters*.png), keeping every existing filter, including the "More filters" rows. Keep trip-length rules, blocked dates, sort and filter logic.
```

**Prompt 2-4: Listing**
```
Restyle VehicleDetailScreen per SPEC section 5 (05a–05e PNGs, screens/05-listing.html): hero gallery with the video chip and progress bar (no sound button), sticky header, Instant book, Discounts and Kilometres rows, host card, Car features grid with the old icons in assets/icons, About, Reviews, the pickup map, and the bottom bar with Continue (and the discount pill when it applies). Remove "How your trip works". Keep favourites, share, host profile, gallery, autoplay rules and proceedToCheckout.
```

**Prompt 2-5: Review and request**
```
Restyle BookingCheckoutScreen per SPEC section 6 (06a–06e PNGs, screens/06-review-and-request.html): trip group with free cancellation, the Pick up / Delivery control with the delivery address field and suggestions, the extras tiles, message field, the live price summary (extras, delivery, weekly/monthly discount, trip fee, then the Kilometres included row under the total: dailyKm × days, or Unlimited when that extra is ticked), Pay with, the note (host's usual reply time + the existing 8-hour rule; show only the 8-hour sentence until the API returns a reply time), and the agreement checkbox at the bottom that keeps Request to book disabled until it's ticked (and until a delivery address is set). Book now for instant-book rides. Keep submitBooking, quotePricing, payment and the booking payload exactly as they are.
```

**Prompt 2-6: Verify sheet + confirmations**
```
Turn VerificationStepsScreen into the Verify sheet (SPEC section 7) shown from Request to book and from the Home card, then continue the booking after Didit. Replace BookingRequestConfirmationScreen with Request sent (section 8) and You're booked (section 10). Port illustrations/request-sent.html and instant-book-confirmed.html with react-native-svg + Reanimated (same shapes, colours and timings; final frame for Reduce Motion). Don't build Request saved (section 9) unless Michael approves backend change 1.
```

**Prompt 2-7: Request saved (approved by Michael, Nov 27)**
```
Implement SPEC "Backend changes" item 1 in apps/api (awaiting_verification status, Didit webhook transitions, notifications, status on guest booking payloads; tests; deploy to bedev only). Then build Request saved (section 9) with illustrations/request-saved.html, and show "Checking your licence" on the trip in Trips.
```

**Prompt 2-8: QA**
```
Go through every Section 2 screen on the simulator in light and dark, at large Dynamic Type, with Reduce Motion on and off, and compare each with its reference PNG. Test: search by city, by current location and from a recent search; dates with blocked days and trip-length limits; every filter; a listing with a video, discounts and reviews; checkout with each extra, delivery with an address, a 7-day trip (weekly discount line), the agreement box gating the button; first booking with missing verification (sheet), instant book, and a normal request. Fix what you find, then list any differences in BUILD-NOTES.md.
```

---

## Cursor prompts: Section 3, Your trips

Run these after Section 2 is finished. Paste them **in order**, and check each on the simulator (light and dark) against `03-trips/reference-png/` before the next. Write anything that can't match in `03-trips/BUILD-NOTES.md`. Back up first (git branch or zip) like the earlier sections.

**Prompt 3-0: review first (no code)**
```
Read design/redesign/03-trips/ (SPEC.md, every PNG in reference-png/, the HTML pages in screens/, the illustrations and p3_art.py, assets/) and design/redesign/FOR-CLAUDE.md.
Then read the current code: screens/RentalManagerScreen.js, RentalRequestScreen.js, ActiveRentalsScreen.js, RentalHistoryScreen.js, RentalAgreementsScreen.js, CompletedRentalAgreementScreen.js, GuestBookingDetailsScreen.js, HostBookingDetailsScreen.js, GuestCheckInScreen.js, GuestVehicleConditionPhotosScreen.js, HostVehicleConditionPhotosScreen.js, PhotoShootScreen.js, GuestRentalAgreementScreen.js, GuestRentalAgreementSignScreen.js, HostRentalAgreementSignScreen.js, GuestCheckoutScreen.js, HostCheckoutScreen.js, GuestCheckoutTripCompleteScreen.js, HostCheckoutTripCompleteScreen.js, GuestHostReviewScreen.js, ExtendTripScreen.js, components/GuestBookingCard.js, context/GuestBookingsContext.js, utils/bookingLifecycleSync.js, utils/hostBookingFilter.js, services/bookingsApi.js, constants/guestRentalAcknowledgmentTerms.js, navigation/AppNavigator.js, and in apps/api: bookings.service.ts / bookings.controller.ts (lifecycle, signAgreement, condition photos, extension, transitionStatus, host payout transfer), host-earnings.ts and payments.service.ts (off-session charges, transfers).
Do NOT write code yet. Reply with:
1. A plan: files to create or change, in order.
2. Every lifecycle key the app reads or writes today for check-in, check-out, photos and signatures, and how SPEC Backend changes 1–2 map onto them without breaking old trips.
3. Anything in the spec that conflicts with the current code, API, statuses or navigation (including notifications and deep links that open the old trip screens).
4. Anything unclear or missing.
5. Packages to add and native rebuild steps.
```

**Prompt 3-1: shared pieces + scenes**
```
Build the shared pieces in 03-trips/SPEC.md "Shared building blocks": components/ui/Segmented.js, TripCard.js (big and row), ProgressBar4.js, ChargeSwitchRow.js, ReceiptLines.js, StatChips.js and Celebration.js (ResultScreen with a scene on top). Then build the nine scenes in SPEC section 14 as components/illustrations/*Art.js, the same way as RequestSentArt / InstantBookedArt (react-native-svg + Reanimated), following illustrations/*.html and the timings in p3_art.py S3_CSS. Reduce Motion shows the finished frame with no confetti. Add all of them to the dev UI kit screen in light and dark. Don't restyle any screen yet.
```

**Prompt 3-2: Trips tab**
```
Rebuild the Trips tab (route RentalManagerScreen) per SPEC section 1 (01a–01e PNGs): Guest / Host and Upcoming / Past switches, Happening now, Waiting on (8-hour countdown, Checking your licence), Coming up, Past with stats, Leave a review card, months and folded older periods; Host Upcoming with ride chips, Needs your reply (Accept / Decline on the row, same calls as RentalRequestScreen), Today, On the road, This week, Later, Your rides; Host Past with Earned in [year] + Payouts and per-trip earnings. Keep RentalRequestScreen, ActiveRentalsScreen, RentalHistoryScreen and RentalAgreementsScreen registered but make them open the Trips tab on the matching view, so notifications and deep links still land correctly. Use the existing booking data and filters.
```

**Prompt 3-3: Check-in, agreement, trip started**
```
Restyle the guest upcoming trip (SPEC section 2, 02-upcoming-trip.png) in GuestBookingDetailsScreen. Rebuild the check-in camera (section 3, 03a–03f PNGs) on the existing PhotoShootScreen flows: 10 guest steps with the stencils in 03-trips/assets (copy them to assets/, Metro can't require @3x names), fuel level chips after the fuel photo, typed odometer after the odometer photo, the Done grid with Existing damage. Return and the host's own check-in / return use the same screen with the 8 car steps (no licence). Then the agreement (section 4): short version + typed full-name signature + checkbox, the full agreement page with the agreement record, and Trip started (section 5) after signing. Build SPEC Backend changes 1 (per-person signature, terms accepted at booking and at accept / instant book) and 2 (readings, locked after signing / ending) in apps/api with tests, deploy to bedev only. Update the Review and request checkbox text and the host Accept line. Keep the photo upload, checkin/start and trip/start calls.
```

**Prompt 3-4: Trip in progress, extend, cancel**
```
Restyle the active trip (SPEC section 6, 06a–06c + dark) in GuestBookingDetailsScreen: road-scene header with time left, quick actions, Your trip, Kilometres, Extras, Documents, End trip. Restyle the ending-soon reminder (06d). Rebuild ExtendTripScreen as the sheet (7a), then Extension requested (7b, new), Extension approved (7c) and declined (7d) with their scenes, opened from the trip and from the push notifications. Restyle cancel (11a) and Trip cancelled (11b, refund scene) and Host cancelled (11c). Same extension, cancel and refund calls as today.
```

**Prompt 3-5: Return, trip complete, review**
```
Restyle the guest return (SPEC section 8): return photos (8 steps, fuel and odometer required), End trip with the hold-to-end button (1.4 s, haptics, VoiceOver confirm), then Trip complete (8b) with the trip-complete scene and the real km driven. Restyle GuestHostReviewScreen (9a) keeping the current compliments and private note, and add Review sent (9b). Restyle the past trip (section 10) with the receipt, photos and Book this ride again.
```

**Prompt 3-6: After-trip charges API**
```
Build SPEC Backend changes 3, 4, 5 and 6 in apps/api: the preview and submit endpoints for after-trip charges with the charge rules (server computes every amount), off-session charge on the guest's saved card like extension charges, Connect transfer of the host share, saved result on the booking, guest notifications (push, in-app, email), declined-card retries, the 24-hour send window and the 48-hour help request. Update the acknowledgment terms constant (and the host copy if it mirrors it). Tests for the charge maths listed in the SPEC. Deploy to bedev only and tell me the endpoints.
```

**Prompt 3-7: Host screens + guest charges**
```
Restyle HostBookingDetailsScreen (SPEC 12a). After the host's return photos, open the Return inspection (12b, live in screens/12b-host-return-inspection.html) driven by the preview endpoint: readings, the charge switches with their rules and photo requirement, You get / guest pays, Send $… in charges or No charges, close trip. Then Trip closed (12c). Restyle Report an issue (12d) and Report sent (12e). Build the guest After-trip charges screen (13) opened from the notification and from the past-trip receipt, with Get help for 48 hours.
```

**Prompt 3-8: QA pass**
```
Go through every Section 3 screen on the simulator in light and dark, accessibility-large text and Reduce Motion, with a real bedev trip: book → accept → check in (guest and host) → sign → trip started → extend (approve and decline) → return → trip complete → review → host return inspection with charges → guest after-trip charges → past trip receipt. Also a trip where the host skips check-in, and one with no charges. Compare with 03-trips/reference-png and write what differs, and the timings of each scene, in 03-trips/BUILD-NOTES.md. Cancel the test bookings when you're done.
```

---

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
