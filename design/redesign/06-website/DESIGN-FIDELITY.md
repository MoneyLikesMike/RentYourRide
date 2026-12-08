# Design fidelity pass: make the live site match the boards (Dec 8, 2026)

Claude compared the live site (www and fedev, 1440 px desktop and 375 px phone) with the boards in `*/reference-html/` and the design canvas. Side-by-side images are in `design-fidelity/` (board on the left, live on the right where both are shown).

**Michael's rule: match each board exactly.** The boards are the source of truth for background, layout and component styling. Behaviour, data and copy stay as built (the SPEC and the app's rules still win on content).

How to check your work: for every page below, open the board's reference HTML at 1440 px next to the fedev page at 1440 px, then at 390 px, and fix until they match. Don't stop at the items listed. They're the largest gaps, not every gap.

---

## 1. Page backgrounds (the light teal, #EEF8F8 = `--ui-page`)

Live is white (#FEFFFF) on almost every page. The boards use three patterns:

**A. Full light-teal page** (#EEF8F8 from the top of the page to the footer, white cards on top):
- Profile hub `/profile` (WebProfile)
- Log in, Sign up, Phone verify, Licence verify (WebLogin, WebSignup, WebPhoneVerify, WebVerify, both W1 and W2 copies)
- Checkout and Booking confirmed (WebCheckout, WebConfirmed)
- Phone check-in start (WebCheckIn)

**B. Light-teal strip behind the header, then a white page.** The strip runs edge to edge from the top of the page to just below the floating glass header (88 px tall at desktop). Below it the page is white. It applies to:
- Every other account page: Personal info, Login and security, Payments, Travel credit, Invite friends, Favourites, Notification settings, Notifications inbox, Public profile `/u/:id`
- Hosting: Your rides, Manage a ride, Calendar, Payouts (and detail, settings, setup), Automatic messages, List your ride wizard
- Trips: host trips list (WebTripsHost), past trips list (WebTripsPast), every trip page (WebTripUpcoming, WebTripActive, WebTripPast, WebHostRequest, WebHostTrip, WebHostReturn, WebAgreement)
- Messages (WebInbox). Live is a full teal page here, so change it to the strip and a white page.

**C. Light-teal intro band on marketing pages,** covering the eyebrow, title and intro, then white:
- How it works (band 423 px), Help centre, Learn, News, Protection and insurance, Terms and policies, Contact. The band ends below the intro.
- About (544 px), Host your ride `/host` (688 px), Get the app: a taller teal hero that holds the hero content (see section 4).

**No teal (white page):** Home (keeps its teal hero illustration), Search `/find-your-car`, Listing page, guest Trips list (WebTrips).

Dark mode: keep following the device. Use `--ui-page` for the teal so it flips with the theme.

## 2. Global components (fix once, applies everywhere)

1. **Account and hosting side menu** (WebProfile, WebPayments, WebRides, WebTripsHost and others):
   - No white card or shadow around the menu. The items sit straight on the page, under a small "ACCOUNT" / "HOSTING" label.
   - The active item is a **dark pill** (#17252A, white text, white icon), not the light mint pill.
   - **Every item has an icon,** hosting items included (live hosting items have none).
   - Items are about 48 px tall, and the menu column is 260 px wide.
2. **The hosting menu must be identical on every hosting page.** On `/profile/trips?role=host` (Requests and trips) it shows only Your rides, Requests and trips and Payouts. Calendar and Automatic messages are missing.
3. **Top menu active tab:** on Trips and Host your ride pages the active tab is a dark pill (#17252A, white text), as in the boards. The Explore pages (search, listing) keep the light pill (WebSearch, WebListing).
4. **List rows with icons:** the boards put a teal line icon at the start of each row in Verified (Profile), Notification settings, Payments rows and similar lists. Live rows have no icons.
5. **Tabs:** Upcoming / Past on the trips pages is a segmented pill control (WebTripsHost), not underline tabs with the orange line.

## 3. Page-by-page (largest gaps)

**Profile `/profile`** (WebProfile):
- The avatar is an 88 px teal gradient circle with a white initial.
- The card shows "City · Joined 2026", with **Edit profile** on the right side of the card.
- The licence banner's chevron is pinned to the far right.
- Verified rows have icons.
- Page pattern A.

**Payments** (WebPayments):
- All cards sit in one white card: dark square brand badge (VISA / MC), number and expiry, then the Default chip and •••, and a final "**+ Add a card**" row inside the card. There's no "Add a card" button at the top right.
- Travel credit and Receipts are **two tiles side by side**: a mint tile with a large amount and "Manage", and a white tile with "See all".
- The payouts note is a mint banner with a bank icon.

**Notification settings:** row icons (see 2.4).

**Trips, guest list** (WebTrips):
- A Guest / Host switch at the top right.
- The next trip is a large card: photo left, status chip, car name, dates, and the steps Booked → Check in → Drive → Return. Below it are Message host and Check-in details buttons.
- Past trips are photo cards in a grid.
- **Bug:** the empty state ("Nothing coming up") shows an empty mint box where the illustration should be.

**Trips, host list** (WebTripsHost):
- Sections are "Needs your reply" (count badge), "Today · Mon, Nov 30" and "On the road".
- Action buttons sit inside the cards ("Review", "Check in with guest", "Inspect when it's back"), with car thumbnails.
- Live is a plain list grouped by status with avatars only.

**Host trip page** (WebHostTrip):
- **No large car photo at the top.**
- The page starts with the title block: status chip, Trip #, "Amara's trip", car · dates.
- Then the guest card (avatar, "Licence verified" chip, Message, View profile), Handover, Extras the guest added, More.
- Earnings card in the right column.
- Check the guest trip pages the same way against WebTripUpcoming / Active / Past.

**Your rides** (WebRides):
- "List another ride" button at the top right of the title.
- The payout banner is the warning style, with an icon and an inline "Finish setup" link.
- Rides show as a **3-column grid of cards with large photos**: status chip on the card, a line such as "Smart price · $54–$66 a day · Instant book", and drafts with a full-width Continue button. Live is a full-width list with small thumbnails.

**Calendar** (WebHostCalendar):
- Three columns: ride chips and the month grid in a white card, plus a right column of cards (the day panel, Coming up, Away for a while), with Save at the top right.
- Booked days are filled teal blocks with the guest name. Same-day turnover is split teal/orange, and blocked days are hatched.
- Live is one column, with thin bars.

**Automatic messages** (WebAutoMessages):
- A **2×2 grid** of trigger cards.
- The fill-in parts show as highlighted chips inside the message text. Live shows raw `{guest}` text with a chip row repeated under every box and once at the top.
- Saved replies have a reply icon, the quote and Edit, plus a "New reply" button at the top right.

**Search** (WebSearch):
- The results and map line up with the 1200 px content width of the header. Live runs edge to edge, wider than the header.
- Optional: a soft light map style to match the board's map.

**Listing page** (WebListing): close to the board; only small spacing differences.

## 4. Marketing pages

- **How it works** (WebHowItWorks): teal intro band. Guests and hosts each get a row of **4 step cards** (large 01–04 number, icon at the top right), with the section button beside the section title.
- **Host your ride** (WebHostLanding): teal hero with **two columns**: text, buttons and checks on the left, the earnings calculator card on the right (slider, "Your ride" and "City" dropdowns, List your ride button). Then 3 step cards.
- **About** (WebAbout): teal hero with two columns and the photo on the right. The mission section has two columns. **The 3 value cards are equal width with icons.** Live squeezes them into narrow cards with big wrapped titles, which looks broken.
- **Help centre, Learn, News, Insurance, Terms, Contact, Get the app:** add the teal intro band, then compare each against its board in the canvas (WebHelp, WebLearn, WebNews, WebInsurance, WebPolicies, WebContact, WebDownload) and fix the layout gaps.

## 5. Phone

Check every page at 390 px against the board's phone layout where there is one (the Mobile* boards for check-in). The backgrounds above apply on phones too.
