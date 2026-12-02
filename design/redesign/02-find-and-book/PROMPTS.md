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
