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
