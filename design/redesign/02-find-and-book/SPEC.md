# Section 2 — Find & book a ride (app)

Guests find a ride, check the listing, choose extras and delivery, and request or instantly book it. Same rules as Section 1: **looks come from this folder; behaviour, data, API calls, route names and validation stay as they are**, except where this spec says the flow changes. Use `constants/theme.js` tokens and the `components/ui/` pieces from Section 1. Day and night via `useThemeColors()`. Respect Reduce Motion.

Wording: guests, hosts, and **rides** (Nov 27). "List your ride", "Earn with your ride", "Your rides". Plain "car" only for the physical object or vehicle type ("Car features", the "Cars" chip).

Website versions of these screens come later, with the website section.

```
02-find-and-book/
  SPEC.md            ← this file
  reference-png/     ← 390×844 @2x renders (light + some dark), incl. scrolled and interactive states
  screens/*.html     ← clickable pages (open in a browser; tap extras, Delivery, the checkbox, photo dots…)
  illustrations/     ← the three confirmation animations as standalone HTML (exact SVG + CSS timings)
  assets/            ← the old-app feature and extras icons used here (copies of assets/icons/*@3x.png) + sample car photos
```

---

## Flow

```
Home ──"Where to?"──▶ Where to? (search) ──place──▶ Dates sheet ──▶ Results ──▶ Listing ──Continue──▶ Review and request
  │                                                                   │                                   │
  │                                                         Filters sheet                    Request to book
  │                                                                                                     │
  └─ "Get verified now" card ──▶ Verify sheet (07)          missing email / phone / licence? ──▶ Verify sheet (07)
                                                                                                        │
                                                    instant book ──▶ You're booked (10)
                                                    request      ──▶ Request sent (08)
                                                    licence still under review ──▶ Request saved (09)  ← needs backend, see below
```

---

## Shared building blocks (new in this section, reuse everywhere)

| Component | Spec |
|---|---|
| **TabBar** (`components/ui/TabBar.js`) | Replaces the bottom menu on the four main tabs: Explore (`HomeTab`), Trips (`RentalManagerScreen`), Messages (`ChatScreen`), Profile (`ProfileScreen`). Route names stay the same. Floating pill: left/right 18, bottom 26 (+ safe area), height 64, radius 32, padding 0 8, background white at 58% with 24 px blur (`expo-blur`), 1 px white 75% border, shadow 0 12 32 rgba(23,37,42,.14). Inactive tab: 48 × 44 icon only, 22 pt, `#687175`. **Active tab** expands into a pill: teal at 16% background, deep-teal icon (20) + label (Nunito 800, 14), padding 10 16. Dark: background `surface` at 70%, inactive icons `textSecondary`. Ref: bottom of `01-home.png`. |
| **RideCard** (`components/ui/RideCard.js`) | The photo card on Home and Results. Replaces the look of `components/ListingCard.js`; keep its data helpers (`formatListingTrustLine`, `getListingTripSubtotal`, `isNewHostListing`, favourites). Full-bleed photo, radius 28, gradient overlay from transparent at 45% to rgba(23,37,42,.78). **Top-left:** instant-book mark when `listing.instantBooking`: a 36 glass circle (white 72% + blur) holding a filled yellow bolt (#FBAF5D, outline #D98B33, 20 pt), labelled "Instant book" for screen readers. **Top-right:** heart in the same 36 glass circle (existing favourite toggle). **Bottom-left, 16 in:** name (Nunito 800, 18, white), rating line, meta (600, 13, white 85%). **Bottom-right:** price on a glass pill (`$58` 800/15 ink + `/day` 700/12 `textSecondary`). **Rating line** follows the current card logic: "★ 4.9 · 23 trips" (yellow star, 800/13), or the New host mark when the host has no trips: a small filled yellow sparkle (14, `#FBAF5D`, thin `#D98B33` outline) + "New host" (800/13, white), no pill. **No discount tags on cards** (Michael, Nov 26). Results: full width × 320. Home strips: 270 × 330, horizontal scroll, gap 14. |
| **Sheet** (`components/ui/Sheet.js`) | Bottom sheet used by Dates, Filters and the Verify sheet: white (`surface` at night), top corners 28, handle 36 × 5, scrim `scrim`, round close button (IconButton "close") top-left. Swipe down / scrim tap closes (except where noted). |
| **Chip** | Capsule, 38 high, padding 0 14, Nunito 800 14. Off: `surface` with 1.5 `separator` border. On: ink (`dark`) background, white text. Optional 16 pt leading icon. |
| **Instant-book bolt** | `components/ui/InstantBolt.js`: the filled bolt above at any size, so cards, the listing and filters share one shape. |

---

## 1. Home — restyle `screens/HomeScreen.js`
Ref: `01-home.png`, `01-home-dark.png`, `screens/01-home.html`

- **Header**: the road scene from Section 1 (`components/RoadScene.js`) behind the top 380 pt, with sun (day) or moon (night) on the right (`{ top: 0.6153, carSize: 46, sunX: 0.9, sunY: 0.68 }`). Over it: "Hi [first name]" (800, 15, white; "Hi there" for guests or when there is no first name), title "Where are we / driving next?" (Carter One 38, line-height 1.02, white), bell button (glass circle 40, top-right) → existing notifications.
- **"Where to?" pill** (white glass, radius 22, height 64, overlapping the bottom of the scene): bold "Where to?" + "[city] · Any dates / Nov 27 – Nov 29" (600, 13, `textSecondary`), teal search circle on the right. Tap → **Where to?** screen (1b).
- **Category chips** (horizontal scroll): All, Cars, SUVs, Trucks, Vans, Instant book. They filter the strips below client-side (vehicle type from `formatListingVehicleType`, instant book from `listing.instantBooking`). New, but uses existing data only.
- **"Get verified now" card**: only for signed-in guests who haven't finished `buildAccountSetupSteps`. Progress ring "2/3", title, "Add your licence so booking takes one tap", chevron → the **Verify sheet** (07). Hidden for guests browsing without an account and when done.
- **Strips**: keep the three existing discovery strips: **Near you**, **Best value this week**, **New hosts** (subtitle "First-booking deals"). Each: title (800, 22) + "See all" (teal 800) → Results for that strip, then RideCards 270 × 330.
- **Earn card** (photo version, Michael Nov 27; match `01-home.png` and the card at the bottom of `screens/01-home.html`): 150 high, radius 28, margin 26/20, background `ink` (#17252A) in day and night. A ride photo (`assets/front.jpg`; in the app use a bundled ride photo) on the right: 230 wide, full height, offset 40 past the right edge, cover, opacity 0.55, under a left-to-right gradient from `ink` at 45% to transparent so the text side stays solid. Left (inset 20, top/bottom 22): "Earn with your ride" (Carter One 24, white) and "You set the price." (600, 14, white 80%); at the bottom a **teal** capsule "List your ride" + chevron (800, 14, white, padding 8×14). Whole card → existing `startListRideFlow`.
- TabBar at the bottom (Explore active).
- Keep: location detection, `EmptyVehicleSearchScreen` when nothing is near, loaders, deep links.

## 1b. Where to? — new screen (replaces the Places field on Home)
Ref: `01b-where-to.png`, `screens/01b-where-to.html`

- Opens from the Home pill (slide up, full screen). Close (×) top-left, title "Where to?".
- **Search field** focused on open: 56 high, radius 18, `fill`, 2 px teal border while focused, search icon, clear (×) button. Uses the existing `GooglePlacesAutocompleteField` (types: cities, airports, addresses, hotels as today; placeholder "City, airport, address or hotel").
- "Use current location" row (teal, 40 mint icon tile) → existing `handleCurrentLocation`.
- **Suggestions** list from Places: 40 × 40 `fill` icon tile (pin, or plane for airports), bold name + secondary line, hairline separators.
- **Recent searches**: last 5 searches with their dates, stored on the device (AsyncStorage). New, device-only, no API. Hide the section when empty.
- Picking a place or current location → **Dates sheet**. Picking a recent search with dates → straight to Results.

## 1c. Launch and Home loading speed (Michael's recording, Nov 27)
What the recording shows on the iPhone 18 Pro simulator: ~8 s of blank mint while Metro downloads the dev bundle (dev builds only; not in TestFlight), then the 5.5 s launch video (logo writes on, idles, tagline types, then **holds ~1.7 s**), then **~3 s of a blank white screen**, then Home with a spinner for **~10 s** before any ride shows.

Causes in the code:
- `components/LaunchSplashVideo.js` plays the full 5.5 s `assets/splash/ryr_launch_animation.mp4`, and `MainApp` only mounts after it ends (`App.js` renders the splash *instead of* the app). Auth restore, navigation and Home all start from zero after the video, on a white `root` background.
- `HomeScreen.loadDiscovery` only starts when Home mounts, and runs **in sequence**: location permission → `getCurrentPositionAsync` (slow cold GPS fix, worst on the simulator) → `searchListings` within 80 km → if fewer than 3 rides, a **second** `searchListings({})` for everything → then render.

Fixes:
1. **Shorter launch animation:** use `01-get-started/assets/ryr_launch_animation_short.mp4` (2.4 s, made from the same video): the logo writes on with its shine at 1.35×, the idle is cut, then "experience more, together" no longer types letter by letter: the three words fade up one after another (120 ms apart, 0.4 s each, 16 pt rise), then a short hold (Michael picked this one, Nov 27). Same 1080×1920, same mint, no audio.
   **The exit (in the app, not in the video):** when the video ends and Home is ready, the splash overlay fades out over 300 ms while the logo scales 1.0 → 1.04 (ease-in), and Home, already drawn underneath, fades in from 0 and rises 8 pt (300 ms, ease-out). Reduce Motion: a plain 200 ms crossfade. Only on a cold start; coming back from the background never replays it. Same 1080×1920, same mint background, no audio.
2. **Load the app behind the animation:** mount `MainApp` underneath the splash from the start (the splash becomes an overlay with `pointerEvents="none"` once it ends), so fonts, auth, navigation and Home's first search run *during* the 2.3 s. Fade the overlay out (200 ms) when the video has ended **and** the first screen has laid out, with a hard cap of 3 s after the video ends.
3. **No white gap:** the app root, the navigation theme background and the first screen's background use the splash mint `#DFF2F1` until the first screen has drawn (night: the night page colour). Never show plain white between the splash and the first screen.
4. **Rides fast:**
   - Show the **last rides shown** right away from a small device cache (AsyncStorage, the last pool for the last place), then refresh in the background and swap in the new rides without a jump.
   - Location: use `getLastKnownPositionAsync` first (instant), and only ask for a fresh fix in the background; give the fresh fix a 2 s timeout. If permission was never granted, don't prompt on launch: search by the last searched city, or everywhere.
   - Run the 80 km search and the everywhere search **at the same time** (`Promise.all`) and use whichever fits, instead of one after the other.
   - Start this search as soon as the app mounts (during the launch animation), not when Home mounts.
   - Load ride photos as small thumbnails with caching (`expo-image` with a memory/disk cache if it's available, otherwise the existing Image with a thumbnail URL).
   - Log the time for each step (location, each search, first ride drawn) in dev, and write the numbers in BUILD-NOTES.md.
5. **Skeleton instead of a spinner** while there's nothing cached yet (`01c-home-loading.png`, `01c-home-loading-dark.png`; canvas "Home — rides loading (skeleton)"): the header, Where to?, chips and the Get verified card draw normally; each strip shows a title bar (120×20) + "See all" bar (54×14) and two 270×330 card shapes (radius 28, `#E9F4F3`; night `#24403F`) with two bars and a heart circle in white 75% (night 10%), and a soft shimmer sweeping left to right every 1.4 s. Reduce Motion: no shimmer. Screen readers hear "Loading rides". The same skeleton cards are used on Results while a search runs.

## 2. Dates — booking mode of `screens/CalendarScreen.js` as a sheet
Ref: `02-dates.png`, `screens/02-dates.html`

- Sheet (top 60 pt from the top), title "When do you need it?".
- Two tiles side by side (radius 18, `fill`): **Pick up** and **Return**, date (800, 17) over time (600, 13). Tapping the time opens the existing time picker (host hours of operation still apply).
- Month grid: 46 pt circles. Selected start/end teal circle with white text; days in between on a mint band. **Booked / blocked days** greyed with a strike, not tappable. "Greyed-out days are already booked." under the grid.
- Bottom: "Clear" (text button) + primary "Show rides · 2 days" (live day count). From a listing or checkout the button reads "Save dates".
- Keep: trip-length rules ("Trip length not allowed"), blocked-day alerts, `bookingDates` shape, the `returnTo` logic. **Host availability mode** (blocking dates, hours of operation) is not part of this section; leave it as it is.

## 3. Results — restyle `screens/SearchResultsScreen.js`
Ref: `03-results.png`, `03-results-dark.png`, `screens/03-results.html`

- Top bar (white, 54 pt from the top): back button, centred search pill "[city]" over "Nov 27 – Nov 29 · 10 AM" (tap → Where to? / Dates), filters button (44 circle) with a teal count badge for active filters.
- Quick chips row: Instant book (bolt), Delivery (truck), SUV, Under $60, Pet friendly. They toggle the same filters as the sheet.
- "[n] rides · prices include all fees" (700, 14, `textSecondary`), then full-width RideCards (gap 16). The meta line shows "SUV · 5 km away · $116 total" using `getListingTripSubtotal` (no discount tags here).
- City with no rides → the **City not served** screen (see "Answers to Cursor's 2-0 review", item 3; 03d/03e PNGs).
- **Map button**: floating "Map" pill (ink, white text, map icon) centred above the tab bar. Opens **3b. Results map** (decision 3, Nov 27: build it).

## 3b. Results map — new view of `SearchResultsScreen` (03b–03c PNGs, screens/03b-results-map.html)
Same search results, same header (back, search pill, filters button with count) and quick chips. Toggling List ⇄ Map keeps the search, dates, filters and sort.
- **Map**: full-bleed `react-native-maps` `MapView` (already installed, same as the listing map) under the header. Fit it to the results on open. Apple Maps, as on the listing: the standard light appearance in day, the dark appearance at night (no custom Google style).
- **Price pins**: one per result, at the ride's **approximate** location (the same approximate point the listing uses for its 350 m circle — never the exact address). A pill with the daily price (800, 14), white with ink text, with a small pointer below and a soft shadow; instant-book rides get the small yellow bolt before the price. **Selected pin**: ink background and white text (night: teal with ink text), scaled 1.12 with a spring, drawn above the others. Pins that overlap cluster into a teal circle with the count; tapping a cluster zooms in.
- **Ride card**: floating white card (radius 24, 10 padding, shadow) above the tab bar, for the selected pin: photo 112×112 (radius 18), name (800, 16) + yellow bolt for instant book, rating line (★ 4.9 · 23 trips, or the sparkle + "New host" mark), "SUV · 5 km away" (600, 13), "$58 /day · $116 total". Heart top-right. Tapping the card opens the listing. Swipe the card left/right to move to the next/previous ride; the map pans to that pin and selects it. The first result is selected on open.
- **List button**: same pill as Map, with the list icon, centred above the card; goes back to the list view.
- **My location**: round white button (44, navigation arrow in deep teal) at the right, level with List. Shows the blue location dot; asks for location permission only when tapped (existing `expo-location`).
- **Search this area**: white pill with a search icon under the chips, shown only after the map is panned or zoomed. Tapping it re-runs the existing search centred on the map (the API's location search; if it can't search by coordinates, note it in BUILD-NOTES.md and keep the button hidden).
- **No results in the area**: keep the map, hide the card, and show a small white card "No rides here. Try zooming out or changing your dates."
- Reduce Motion: no pin spring; the map jumps instead of animating.

## 4. Filters — `components/ResultsFiltersSheet.js` (redesigned Nov 27: every filter shown, nothing hidden behind "More filters")
Ref: `04f-filters-all-options.png` (the whole sheet, top to bottom), `04a-filters-top.png`, `04b-filters-type-features.png`, `04c-filters-make-year-colour.png`, `04d-filters-bottom.png`, `04a/04b-…-dark.png`, `04e-filters-make-and-model.png`; `screens/04-filters.html`, `04-filters-dark.html`, `04e-filters-make-and-model.html`. On the canvas: "Filters sheet", "Filters — every option (full length)", "Filters · Make and model".

- Sheet (top 60, radius 28), handle, close (×, 40 circle, `fill`), title "Filters" (800, 18), and on the right a quiet count of active filters ("6 on", 700 14 `textSecondary`; hidden at 0). The body scrolls; the footer stays: "Clear all" (800 16, underlined) + primary "Show [n] rides" (live count from the current results).
- Section headings Carter One 22; sections separated by hairlines (24 above and below). A heading can carry a right-aligned note (700/600 14 `textSecondary`).
- **Chips** (Sort, Distance, Fuel, Kilometres): 40 high, padding 15, radius full, 1.5 border `separator`, white, 800 14 ink. Selected: ink background, white text (night: white background, ink text). Single-select unless noted.

1. **Sort by**: chips **Best match · Lowest price · Highest price · Closest** (all four existing sorts: Relevance / Price low to high / Price high to low / Distance).
2. **Price per day**: "$30 – $120 · includes fees", histogram (teal inside the range, `separator` outside), two-thumb slider (existing pan logic).
3. **Distance** (note: "From [city]"): chips **50 km · 100 km · 250 km · 500 km · 1,000 km · My province · All of Canada** (the existing `DISTANCE_VALUES`: 50, 100, 250, 500, 1000, prov, national). Current default selected.
4. **Quick picks**: rows with a teal line icon, title (800 16), subtitle (600 13) and a switch (52×32, teal when on): **Book instantly** "No waiting for the host" (bolt), **Delivery** "Host drops it off to you" (truck).
5. **Vehicle type** (note: "2 selected"): a 4-column grid of tiles (radius 18, 2 px border, gap 8) with the **old app's vehicle icons** (now in `assets/`: `car3`, `jeep`, `pickupCar`, `van1`, `truck`, `rv`, `scooter`, `bus` @3x) 30 high and a label (800 12): **Cars, SUVs, Pickups, Vans, Trucks** (commercial truck), **Motorhomes, Motorcycles** (mopeds and motorcycles), **Buses**. Multi-select. Selected: teal border, `fill` background (night `#24403F`), small teal check circle top-right that pops in.
6. **Features** (note: "2 selected"): the same tiles in 3 columns with the 12 old feature icons (32 high). Show the first 6 (Navigation, Bluetooth, Back-up camera, Heated seats, Snow tires, All-wheel drive), then a teal "Show all 12 features ⌄" link that expands to the rest (Remote start, Audio input, USB, Pet friendly, Convertible, Sunroof) and becomes "Show fewer ⌃". Multi-select.
7. **Make and model**: two select fields stacked (56 high, radius 16, 1.5 border; small label "Make"/"Model" 700 12 over the value 800 16; chevron down). Values "Any make" / "Any model". Model is disabled (50%) until a make is chosen. Both open the **Make and model** screen pushed inside the sheet (04e): back button, title, "Search makes" field, then once a make is chosen a `fill` card "[Make] models" with chips "Any [Make] model", "Escape · 2", "F-150 · 2"…, then the list "Makes in [city]" (each row: make, "[n] rides", round radio; selected row bold with a teal check). Footer: "Any make" (resets) + "Done". Makes, models and counts come from the rides in the current search (`vehicleData.make` / `model`).
8. **Year**: two select fields side by side, **From** and **To** (default "Any"), opening the native wheel picker with the years present in the results.
9. **Colour** (note: the selected colour name, or "Any"): a 5-column grid of 40 px swatches with the name under (700 12): White, Black, Gray, Silver, Blue, Red, Brown, Beige, Green, Gold, Yellow, Orange, Purple, Pink, Burgundy (the existing `COLOR_OPTIONS`). Selected: white gap ring + teal ring and a check inside (ink check on light colours). Tap again to clear.
10. **Transmission**: segmented control **Any · Automatic · Manual** (`fill` track, selected segment white with a soft shadow; night: `#2C4246`).
11. **Fuel type**: chips **Any · Gasoline · Diesel · Hybrid · Plug-in hybrid · Electric** (the listing form's `DEFAULT_FUEL_TYPE_OPTIONS`; "Electricity" is shown as "Electric").
12. **Kilometres per day** (note: "Included in the price"): chips **Any · 100+ km · 200+ km · 300+ km · Unlimited** (replaces the slider; filters on `dailyKm`, Unlimited = no daily limit).

- Make, model, year, fuel and transmission read each ride's `vehicleData`. Always show these sections; when no ride in the current results has a value, show the field as "Any" and disabled with the hint "Not listed for rides here" (600 13) instead of hiding the section.
- Night: same layout; see `04a-filters-top-dark.png` / `04b-filters-type-features-dark.png`. The old PNG icons have a white background; use transparent versions (or tint them) so no light squares show at night.
- Reduce Motion: no check pop or switch slide.
## 5. Listing — restyle `screens/VehicleDetailScreen.js`
Ref: `05a-listing-top.png`, `05b-listing-middle.png`, `05c-listing-bottom.png`, `05d-listing-photo.png`, `05e-listing-7-day-discount.png`, dark `05a/05b-…-dark.png`; `screens/05-listing.html`

- **Hero 380** (behind the status bar), horizontal paging gallery (existing `FlatList`), tap → existing `ListingPhotoGalleryScreen`.
  - **Video slides** (existing `isListingVideo`): autoplay muted and looping while in view (as today). Bottom-left glass chip "▶ 1 / 4 · Video", thin white progress bar 16 in from each side at the bottom. **No sound button**: listing videos never have sound (Nov 27).
  - Photo slides: the same chip without the play icon ("2 / 4"). Page dots centred (active 22 wide).
  - Floating glass buttons (40): back (left), share and heart (right).
- **Sticky header** after scrolling past the hero: white bar with hairline + soft shadow, title centred (800, 16), the same back/share/heart buttons (keep the existing `stickyActive` logic). Ref: `05b`.
- **Sheet body** (white, top corners 24, overlapping the hero by 24), padding 20, gaps 24:
  1. City badge (mint pill), title (Carter One 30), rating line: yellow star + **4.8** (800) + "· 41 trips · Sedan · Automatic · 5 seats" (700, 15, `textSecondary`). "New host" when no trips.
  2. **Instant book** row (only if `instantBooking`): filled yellow bolt (22), "Instant book" (800, 16), "Your trip is confirmed the moment you book. No waiting for the host to accept." (600, 14). Plain row, no background.
  3. **Discounts** row (only if the host set a weekly or monthly discount): teal tag icon, "Longer trips cost less", "10% off trips of 7+ days · 20% off 30+ days" (built from `weeklyDiscount` / `monthlyDiscount`; show only the ones set).
  3b. **Kilometres** row: teal gauge icon, "200 km a day included" (from `dailyKm`), "Then $0.25 for each extra km" (from `kmOverageFee`). Plain row, same style as Instant book. No trip length and no delivery price on the listing (Nov 27); delivery is shown on Review and request.
  4. **Host card** (border, radius 20): avatar, "Hosted by [Host name]", under it the host's rating line ("★ 4.8 · 41 trips"; "New to Rent Your Ride" for a new host), chevron → existing `openHostProfile`. No "Phone verified" line.
  5. **Car features**: 3-column grid of tiles (radius 18, `fill`, padding 14 6 12) with the **old app's icons** (`assets/icons/*@3x.png`, 40 high) and title-case labels. Only the host's selected features (`listing.carFeatures`), same as today. Keys → icons: navigation `gps`, remoteStart `controller`, backUpCamera `record`, audioInput `audioJack`, usb `usb`, bluetooth `bluetooth`, petFriendly `medal1`, convertible `cabriolet`, sunroof `sunroof`, heatedSeats `heat`, snowTires `tire`, allWheelDrive `chassis`.
  6. **About this ride**: description (16/1.5, `textSecondary`), "Read more" (teal) expands (existing).
  7. **Reviews**: heading "★ 4.8 · 41 trips" + "See all" (teal); horizontal cards 260 wide (border, radius 20): avatar, guest name, month, 5 stars, public text (existing `guestReviews`). Hide the section when there are no reviews.
- **Rating states** (Nov 27, same rule as today's `utils/listingRating.js`; `05f-listing-new-host-top.png`, `05g-listing-new-host-reviews.png`, `screens/05f-listing-new-host.html`):
  - **Has reviews:** "★ 4.8 · 41 trips · Sedan · Automatic · 5 seats" (as designed).
  - **New host** (`isNewHostListing`: 0 trips): the **New host mark** replaces the star and trips: a small filled yellow sparkle (17, `#FBAF5D` with a thin `#D98B33` outline, same family as the instant-book bolt) + "New host" (800) + " · Sedan · Automatic · 5 seats". No pill, no background (Michael, Nov 27: cleaner). Host card: "New to Rent Your Ride". The Reviews section becomes one `fill` card (padding 16×18): the sparkle (30) on the left, "No reviews yet" (800 16), "[Host name] is new to Rent Your Ride. Book this ride and leave their first review." (600 14).
  - **Has trips but no reviews yet:** "12 trips · No reviews yet · Sedan · …" with no star; host card "12 trips"; same "No reviews yet" card but the line reads "Be the first to review this ride."
  - Result cards, the map card and Home cards use the same rule and the same mark: sparkle (14) + "New host" (800 13, white on photos, ink on white cards) when 0 trips, otherwise "★ 4.9 · 23 trips" (or "12 trips" with no star when there are no reviews).
  8. **Pickup & drop-off**: a static map (radius 22, 190 high) with the approximate area as a teal circle (existing `MapView` + `Circle`, radius 350 m) and a glass "Winnipeg, MB" chip; under it "You'll get the exact address once your booking is confirmed."
- **"How your trip works" is removed** (Nov 26).
- **Bottom bar**: "$60 /day" (Carter One 22 + 600 14) over an underlined "Nov 27 – 29 · $120 total" (tap → Dates sheet), and a primary **Continue** (170 wide) → Review and request (existing `proceedToCheckout`). **When a discount applies** to the chosen dates: a yellow "10% off" pill next to the daily price, and the line becomes "~~$420~~ $378 for 7 days" (`05e`).
- Keep: favourites, share, host profile, guest reviews data, `bookingDates`, timezone handling, autoplay pause off-screen.

## 6. Review and request — restyle `screens/BookingCheckoutScreen.js`
Ref: `06a-review-and-request.png`, `06b-…-bottom.png`, `06c-delivery-address-empty.png`, `06d-delivery-address-search.png`, `06e-7-day-discount-delivery-ticked.png`, `06a-…-dark.png`; interactive `screens/06-review-and-request.html` (tap extras, Delivery, the address field, the checkbox)

Header: back, title "Review and request". Scroll content (padding 20, gap 22), then the pinned bottom.

1. **Ride row**: 96 × 72 photo (radius 14), name (800, 17), "★ 4.9 · Hosted by [Host name]".
2. **Your trip** (grouped list): dates row "Nov 27 – Nov 29" / "10:00 AM pickup · 2 days" with "Edit" → Dates sheet (existing `openCheckoutCalendar`); **"Free cancellation until Nov 26"** / "10:00 AM · 24 hours before pickup" with a shield (existing `formatFreeCancelUntilLabel`).
3. **How you'll get it** (card): segmented **Pick up | Delivery · $20** (only when `canDeliver`, i.e. `deliveryPrice > 0`; otherwise just the pickup line).
   - Pick up: pin + "From the host in [city]. Exact spot shared after they accept."
   - **Delivery**: a **Delivery address** field (pin, "Search for an address", search icon) using the existing `GooglePlacesAutocompleteField` (types: address), plus a "Use current location" link (existing `openCurrentLocationPicker`). Tapping the field shows the suggestions list under it: "Use current location" first, then matches (bold street over city/postal). After choosing: the field shows the address and a note "Dropped off here at 10:00 AM. The host picks it up here after." (pickup time from `bookingDates`).
4. **Add extras** ("Optional" on the right): three tiles in a row (radius 20, 2 px border): old-app icon 44 high (`road`, `fuel`, `cleanCar`), name (800, 14), short line (600, 12), price (800, 14). Unlimited km "No overage fees" +$150 · Prepaid fuel "Any fuel level" +$80 · Prepaid clean "Skip cleaning" +$50 (existing state and prices). **Selected**: teal border, `fill` background, a teal check circle top-right that pops in (scale 0.85 → 1, spring), price in deep teal. `role="checkbox"`.
5. **Message to host** field: "Say hi to [Host name] (optional)", placeholder "What's the trip for?".
6. **Price summary** (`fill`, radius 20): "$58 × 2 days" + amount, then one line per selected extra and for delivery (each line fades/slides in), the **discount line** when it applies ("Weekly discount (10%) −$40.60", deep teal 800), "Trip fee" (10% of the discounted rental, existing), hairline, **Total (CAD)** (800, 17). Use the existing `quotePricing` values when present. Under the total, after another hairline, a **Kilometres included** row (Nov 27): teal gauge icon (22), "Kilometres included" (800, 15), sub-line (600, 13, `textSecondary`) "200 km a day × 2 days. Then $0.25 for each extra km.", and the trip total on the right in deep teal (800, 15): `dailyKm × days`, e.g. "400 km" or "1,400 km" for 7 days. When **Unlimited km** is ticked, the value reads "Unlimited" and the sub-line "Unlimited km added. No overage fees." It updates live with the dates and the extra. Same on the website summary card (16 / 14).
7. **Pay with** (grouped list): "Visa ending [####]" + "Change" (existing payment method picker: card, PayPal, Apple Pay).
8. Note (600, 13, `textSecondary`): "[Host name] usually replies within [time]. Hosts have up to 8 hours to reply, or the request is cancelled. First trip? We'll do a quick licence check first." The 8-hour rule is the existing one. "[time]" is the host's typical reply time (backend change 2); if there isn't enough history, drop that sentence. For instant-book rides, drop the first two sentences.

**Bottom** (BottomActions): the **agreement checkbox** (same component as the sign-up terms box) "I agree to the total, the Terms of Service, the cancellation policy and the Privacy Policy." Links: `terms-conditions?section=terms-of-service`, `?section=cancelation`, `?section=privacy` (existing URLs). Then primary **Request to book** (or **Book now** for instant-book rides). The button is **disabled (40%) until the box is ticked, and, with Delivery chosen, until an address is set**. This replaces today's "Agreement required" alert.

Keep: `submitBooking` (idempotency key, blocked-dates re-check, payment intent, `addGuestBooking`), extras/delivery fields in the booking payload, `quotePricing`, the verification gate (now the sheet, see 7).

## 7. Verify before the first booking — `VerificationStepsScreen` as a Sheet
Ref: `07-verify-before-first-booking.png`, `screens/07-verify-before-first-booking.html`

- Opens from **Request to book** when `ensureIdentityVerified` fails, and from the Home "Get verified now" card. Instead of navigating away, show this sheet over the current screen, then continue where the guest was.
- Title "One quick check before your first trip" (Carter One 26), "Hosts hand keys only to verified guests. You only do this once."
- Licence animation card (dark, radius 22): front/back of a licence being scanned (from the canvas; port with react-native-svg + Reanimated).
- Checklist rows showing **only what's missing**: Driver's licence ("Quick secure check", "1 min" pill) → Didit; Email ("Tap the link we sent to …", "Resend"); Phone (number, "Done" tick when verified).
- Primary **Verify my licence** (shield icon) → the existing Didit flow (`LicenseVerificationScreen`); note "Secure ID check by Didit, our verification partner."
- After Didit: approved → continue the booking; still under review → **Request saved** (9) if the backend supports it, otherwise today's "We're still reviewing your license" screen.

## 7b. Licence under review — replaces `screens/LicenseVerificationPendingScreen.js` (Nov 30)
Ref: `07b-licence-under-review.png`, `07b-licence-under-review-dark.png`, `screens/07b-licence-under-review.html`; canvas "Licence under review".

**When it shows:** the guest's Didit licence check is still pending and they try something that needs it:
- tapping the licence step in the Verify sheet, "Get verified now" on Home, or the licence row in Profile → Verification;
- any other action that requires a verified licence (anything that calls `ensureIdentityVerified` and gets a pending status), except booking.
- **Booking while pending** goes to **Request saved** (section 9) instead, once backend change 1 is live; until then, it opens this screen.
It is presented full screen with a close (×) button top-left that returns to where they were.

**Layout** (same family as Request sent / Request saved):
- Top 340 pt: soft `fill` → page gradient (night `#1F3A3D` → page).
- **Illustration** (236 wide, `illustrations/licence-under-review.html` or port from the board): the licence card floating on the mint stage, a teal scan beam sweeping down it on a 2.6 s loop, the text lines on the card gently brightening as the beam passes, and a yellow clock badge (bottom-right) with its hand turning and a slow 3 pt bob. Small twinkling sparkles. No check mark — that belongs to the approved state. Reduce Motion: still frame, no beam.
- Title (Carter One 30, centred): **"Checking your licence"**. Subtitle (600 16, `textSecondary`): "We'll send you a notification and an email as soon as it's done."
- **Status card** (white, radius 22, shadow; same timeline component as Request sent):
  1. ✓ **Licence submitted** · "Today at 8:04 AM" (the Didit submission time; "Yesterday at…" / date when older).
  2. ● **Under review** (pulsing) · "Usually a few minutes. Sometimes up to a day."
  3. ○ **Ready to book** · "Book any ride in one tap."
- **Tip card** (`fill`, radius 18, calendar icon in deep teal): **"You can still request rides"** · "We'll save your request and send it to the host the moment you're approved." Hide this card until backend change 1 is live.
- Bottom: primary **Keep browsing** (closes back to Home / where they were) and "Taking longer than a day? **Contact support**" (existing support/help).
- When Didit approves while this screen is open, swap to the approved state: the clock becomes a teal check with a soft glow, step 2 ticks, step 3 becomes current, title "You're verified", button "Continue" (resumes what they were doing). When Didit asks for new photos, go to the existing licence retake flow.

## 8. Request sent — replaces `screens/BookingRequestConfirmationScreen.js` (request path)
Ref: `08-request-sent.png`, `illustrations/request-sent.html`, `screens/08-request-sent.html`

- Background: `fill` → `background` gradient over the top 380. Close (×) top-left → Home.
- **Illustration** (268 wide, centred, top 90): the guest's phone with a listing card; the Request button is tapped (yellow ripple), turns deep teal with a tick; a teal paper plane flies along a dotted arc to the host's avatar; the avatar bumps and gets a yellow notification dot; a typing bubble with three dots appears. 5 s loop. Reduce Motion: final frame (sent button, dot, no plane).
- Title "Request sent!" (Carter One 30, centred), subtitle "We've sent your request for the [ride] to [Host name]."
- **What happens next** timeline (card): ✓ Request sent · Just now (teal); ● [Host name] is reviewing it · "Usually replies within [time]. They have up to 8 hours." (drop the first sentence when there's no reply-time data) (white dot with a pulsing teal ring); ○ You're booked · "We'll notify you the moment they accept." Connector line teal under done steps, `separator` otherwise.
- Bottom: **View my trip** (→ the trip in Trips) and **Message host** (outline, existing `openBookingChat`).

## 9. Request saved (licence under review) — new screen
Ref: `09-request-saved.png`, `illustrations/request-saved.html`, `screens/09-request-saved.html`

- Same layout as 8. Illustration: a licence card scanned by a teal beam while a yellow clock badge waits; the clock turns into a teal check (approved); a paper plane flies from the licence to the host's avatar, which gets a yellow dot. 5.6 s loop.
- Title "Request saved", subtitle "Your request goes to [Host name] as soon as your licence is approved. Nothing else to do."
- Timeline: ✓ Request saved · "[ride] · Nov 27 – 29"; ● Checking your licence · "We'll notify you when it's done."; ○ Sent to [Host name] · "Automatically, the moment you're approved."
- Bottom: **View my trip**, **Keep browsing** (secondary → Home).
- **Needs the backend change below.** Until it exists, don't show this screen.

## 10. You're booked (instant book) — replaces `BookingRequestConfirmationScreen` (instant path)
Ref: `10-instant-book-confirmed.png`, `illustrations/instant-book-confirmed.html`, `screens/10-instant-book-confirmed.html`

- Same frame. Illustration plays **once** (~3.5 s) then idles: calendar card pops up ("NOV" header, "27" in Carter One), the car drives in from the left with spinning wheels and parks with a small settle, a teal ring draws around 27, a teal check badge pops, a small confetti burst (yellow/teal/deep teal) rises and falls. Idle: calendar floats, headlight glows, sparkles twinkle. Reduce Motion: final frame, no confetti.
- Title "You're **booked!**" (yellow highlighter under "booked!"), subtitle "Your [ride] is ready for Nov 27. No waiting on the host."
- Trip card: photo 84 × 64, "Nov 27 – Nov 29", "10:00 AM pickup · [city]". Grouped list: **Add to calendar** (device calendar), **Get directions** ("Pickup spot from your host"; available once the address is shared).
- Bottom: **View my trip**, **Message host** (outline).

---

## Backend changes (apps/api) needed for this section
1. **Requests saved while the licence is under review** (screen 9), approved product flow from the brand decisions ("if licence approval isn't instant, the request is saved and goes to the host automatically once approved"):
   - Accept a booking submit when the guest's Didit status is *pending*; store it with a new status (e.g. `awaiting_verification`). Don't notify the host yet; don't start the 8-hour reply clock.
   - On the Didit approval webhook: move it to the normal flow (request → notify host and start the 8-hour clock; instant book → confirm), and notify the guest.
   - On rejection: cancel it and notify the guest.
   - Payment: treat it exactly like a normal request, starting from the moment it's sent to the host.
   - Return the status on the guest booking payloads so Trips can show "Checking your licence".
2. **Host reply time** ("usually replies within [time]"): add a typical reply time to the host/listing payload, e.g. the median time between request and the host's accept/decline over their last 20 requests, rounded to a friendly value ("within an hour", "within 3 hours"). Return nothing until the host has at least 3 answered requests, and the app then shows only the 8-hour rule.
3. **City requests** ("Bring Rent Your Ride to [city]"): `POST /v1/city-requests` with `{ city, province, email }` (user id and account email when signed in; works for guests). One request per email and city (a repeat returns success). Store the date. Michael can see the requests per city (a simple list in the existing admin/ops tooling or a weekly email, whichever exists). Rate-limit by IP. Later, email everyone for a city when it launches.
4. Nothing else is needed: videos, reviews, kilometres, discounts, extras, delivery address and free-cancellation are all existing data.

## Decisions (Michael, Nov 27)
1. **Request saved**: decided Nov 27, build it (backend change 1 + screen 9).
2. **Recent searches** on Where to? are stored on the device only (last 5). This works fully: they stay after the app is closed or restarted. They just don't follow the guest to another phone or the website, and they're cleared if the app is deleted. Default: device-only, unless Michael wants them synced to the account (that would need a small API change).
3. **Map button on Results**: decided Nov 27, build it. See section 3b.

## Night mode
Every screen follows `useThemeColors()`. Refs: `01-home-dark`, `03-results-dark`, `05a/05b-listing-…-dark`, `06a-review-and-request-dark`. Feature/extras icons keep their colours. The instant-book bolt stays yellow. The Home road scene uses `night: true` (moon and stars).

## Accessibility
- Cards: one accessible element with "2017 Ford Escape, 4.9 stars, 23 trips, $58 a day, instant book". Heart and filter buttons have labels.
- Extras tiles and the agreement box are checkboxes with checked state; the Pick up / Delivery control is a segmented control (`accessibilityState.selected`).
- Animations are hidden from screen readers and show their final frame with Reduce Motion. Video autoplay stays muted; respect Reduce Motion by not autoplaying.
- Tap targets ≥ 44; layouts scroll at large text.

## Answers to Cursor's 2-0 review (Michael + Claude, Nov 27)
Cursor's plan is approved as written (shared pieces → Home → Where to? → Dates → Results + map → Listing → Review and request → Verify sheet → confirmations → API + Request saved). Answers:
1. **Home greeting:** "Hi [first name]"; "Hi there" for guests or when there is no first name.
2. **Bell for guests:** opens the Create an account sheet (title "Create an account", same as the tabs). Never call the notification settings API without a user.
3. **City not served (the empty-city screen):** restyle it as `reference-png/03d-city-not-served.png` / `03e-city-not-served-sent.png` (`screens/03d-city-not-served.html`). Illustration, "Not in [city] yet", "We need hosts here first. Ask us to come, or be the first to list a ride." A card "Want us in [city]?" / "Tell us and we'll email you the moment rides arrive." with an email field (prefilled and hidden for signed-in users) and the primary button **"Bring Rent Your Ride to [city]"**. After it's sent, the card shows a teal check, "Thanks, we got it" / "We'll email you when Rent Your Ride comes to [city]." Under it: "List my ride here" (outline → the list-your-ride flow) and a "Search another city" link (→ Where to?). The request is saved with backend change 3; until that's live, the button opens the existing support mail-to with the subject "We need Rent Your Ride in [city]". Zero rides *after filters* is a different state inside Results: "No rides match your filters" + "Clear filters".
4. **Distance in Filters:** its own section after Price range, titled "Distance", single-select chips with the existing options (50 km … National), current default selected.
5. **See all:** re-run the same location search the strip uses and apply the same phone-side rule (Near you → sorted by distance, Best value → lowest price, New hosts → hosts with no trips). Results then behaves like any search (filters, map, Search this area). Header pill shows the strip name.
6. **Phone verified on the host card:** dropped. Name, photo and rating line only. No new public flag.
7. **Account progress:** count email, phone and licence only (x/3). Sign up is not a step.
8. **Trucks chip:** includes both Pickup and Truck.
9. **Sort:** keep all four (Best match, Lowest price, Highest price, Closest).
10. **Host reply time:** omit "usually replies within…" until the API returns it; show only the 8-hour sentence.
11. **Kilometres:** use `extras.kmOverageFee` with the existing $0.25 fallback, on the listing and in the Review and request summary.
12. **Message to host:** use the existing `introMessage`; it replaces "Add a note to [host]".
13. **Simulator:** add a dev-only switch (e.g. in the dev UI kit screen, never in release builds) that makes `ensureIdentityVerified` behave as "not verified" or "licence under review", so the Verify sheet and Request saved can be checked on the simulator.
14. **expo-calendar:** approved for Add to calendar; pod install + rebuild as Cursor described.
