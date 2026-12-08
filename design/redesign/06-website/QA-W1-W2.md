# QA: W1 + W2 on fedev (Dec 6, 2026)

Checked by Claude on https://fedev.rentyourride.ca: desktop 1440 and phone 390, light and dark.
Pages: homepage, sign up, log in, 404, search (Winnipeg, with and without dates), the Where and Dates pop-ups, the Filters drawer, the listing page, the logged-out Continue flow, and the result screens at `/dev/results/:kind`.
For signed-in checkout I used Cursor's screenshots in `W2-find-and-book/build-png/`. No booking was submitted.

**Verdict:** W1 and W2 are built and work end to end. The core flows match the boards. None of the issues below blocks fedev testing, but fix the **High** items before the Stage 1 cutover.

---

## High: fix before cutover

| # | Where | Problem | Fix |
|---|---|---|---|
| H1 | Every page (Crisp chat) | The Crisp welcome card opens by itself on desktop and covers content. On a phone, the launcher bubble sits on top of the sticky **Continue** bar on the listing page, the **price pill** on search cards, and the **Show N rides** button in the Filters drawer. | Turn off the welcome card's auto-open and keep the launcher only. Hide the launcher while any dialog, drawer or sheet is open. On pages with a sticky bottom bar (listing on phone, checkout), raise the launcher above the bar, e.g. `bottom: calc(bar height + 16px)`, or hide it there. |
| H2 | Search: Where field | Type "Bran", press Escape: the partial text stays. Submit, and it searches `city=Bran` and shows "Not in Bran yet". | Escape or blur restores the last place that was picked. On submit with no place picked, use the first suggestion. If there is none, keep the pop-up open with "Pick a place from the list". Never search on free text. |
| H3 | Search: Where suggestions | Places results aren't biased to our area. Typing "Bran" ranks Brantford, ON first, not Brandon, MB. | Restrict Places to `country: ca`. Bias to an MB + SK bounds rectangle (`locationBias` / `bounds` with `strictBounds: false`). |
| H4 | Search: map | With dates set, the map opens at street level and doesn't show every result pin. | After results load, `fitBounds` to all pins with padding, and cap the zoom at about 13 for a single pin. Re-fit when filters change the set. |

## Medium

| # | Where | Problem | Fix |
|---|---|---|---|
| M1 | Homepage showcase, camera scene | In light mode `.hm-cam` uses light colours (gradient starts at `rgb(238,248,248)`). It should always look like a dark viewfinder. | Use fixed colours `#2C4148 → #0E1A1E` in both themes, not theme tokens. |
| M2 | Homepage "Best value this week" | The h2 includes the subtitle with no space, so screen readers read "…weekLonger trips cost less". | Move the subtitle out of the `<h2>` into a `<p>` below it. |
| M3 | Homepage Rent card | White text is hard to read on the bright jet-ski photo. | Make the bottom gradient stronger (e.g. `rgba(14,26,30,.75)` at the bottom fading to 0 at 55%). The final photo is still coming from Michael. |
| M4 | Listing page, Pickup & drop-off map | A blank pale band about 60 px tall sits above the map tiles, on desktop and phone. | Make the Google map fill the `.ld-map` box (`height: 100%`, no top padding or placeholder showing above it). |

## Low

| # | Where | Problem | Fix |
|---|---|---|---|
| L1 | Homepage review marquee | The duplicated second set of cards isn't hidden from screen readers. | Add `aria-hidden="true"` to the duplicate set. |
| L2 | `/dev/results/host-declined`, `/dev/results/request-expired` (also `expired`) | They fall back to the "You're booked!" screen. The real screens exist in the code (see build-png), but the dev switch doesn't route to them. | Add both kinds to the dev results page so they can be reviewed on fedev. |
| L3 | Checkout summary, km row | The desktop pickup case says "200 km". The delivery case says "200 km/day". | Use "200 km/day" everywhere, with the trip total on the right ("400 km"). |
| L4 | Fee wording | The listing card and checkout say "Trip fee" (10% of the rental). Check the Fees and charges page and the policy copy use the same name and the same 10%. | Use one label everywhere. |

## Waiting on Michael (not Cursor)

- **Button contrast:** white text on the teal primary button is light, and dark mode looks washed out (result screens, Continue). Decide whether to darken the button teal or use dark text.
- **Marketing photos:** the Rent card (M3) and one more homepage photo.
- **Live checks only you can do:** Apple and Google sign-in, the invite link, and one real test booking (instant book and request) on fedev with a test card, including a 3DS card (`4000 0027 6000 3184`).

## Checked and working

- Sign up, log in and 404 match the boards, with no console errors. The phone dark homepage looks right.
- Search: the date pop-up works, and a date search drops booked rides (5 of 7 show). Trip totals show on cards. "Add dates to see trip totals" shows without dates.
- Filters drawer: it's a real dialog (aria-modal, focus moves in, Escape closes) with live counts. Truck gives "Show 3 rides" and `type=truck` in the URL.
- Listing page: gallery ("Show all 3" on desktop, 1/3 counter on phone), host row, Longer-trips and km rows, features grid, reviews, approximate pickup area, price card with a correct breakdown ($200 × 2 + $40 = $440) and the free-cancellation date. Phone shows a sticky price/Continue bar. Dark mode is fine.
- Logged out, **Continue** opens the "Welcome back · Log in to book this ride" modal (Apple, Google, email). The dates stay in the URL.
- Result screens: Request sent (timeline), You're booked (calendar / directions / message), Card declined, Dates just got booked, Request saved (licence check). The copy matches SPEC. No console errors.
- Checkout (from Cursor's screenshots, pickup and delivery, 1440 and 390): matches WebCheckout. Pickup/Delivery toggle with the delivery fee, message to host, saved card with Change, agreement line with links, the 8-hour note, and the summary card on top on phone.

## Not tested here

Signed-in checkout run live (bookings are never submitted from this side), 3DS, delivery radius check, and a full keyboard-only pass (still open in Cursor's BUILD-NOTES). Test data note: the "2015 Dodge Grand Caravan" listing on bedev has Porsche photos. That's data, not a bug.

---

## Paste into Cursor

```
W2 QA fixes. Work on web-redesign, deploy to fedev only (npm run web:deploy:testing). Do not touch production.
Read design/redesign/06-website/QA-W1-W2.md for the full list.

High
1. Crisp: disable the auto-open welcome card (launcher only). Hide the Crisp launcher while any dialog/drawer/sheet is open (filters drawer, login modal, date/where pop-ups on phone). On pages with a sticky bottom bar (listing on phone, checkout on phone) lift the launcher above the bar or hide it there. Make sure it never covers "Continue", "Show N rides" or card price pills.
2. Where field: Escape/blur restores the last picked place. Submit with no picked place uses the first suggestion; if none, keep the pop-up open with "Pick a place from the list". Never search on free text (city=Bran bug).
3. Places autocomplete: componentRestrictions country "ca", bias to a Manitoba + Saskatchewan bounds rectangle (strictBounds false). "Bran" should rank Brandon, MB first.
4. Search map: fitBounds to all result pins (with padding) after results load and after filters change; cap zoom ~13 for one pin. No street-level zoom when dates are set.

Medium
5. Homepage .hm-cam: fixed dark viewfinder colours #2C4148 → #0E1A1E in both themes.
6. "Best value this week": subtitle out of the <h2> into a <p>.
7. Homepage Rent card: stronger bottom gradient for text contrast.
8. Listing .ld-map: remove the blank band above the map tiles; map fills the box.

Low
9. Review marquee duplicate set: aria-hidden="true".
10. /dev/results: add host-declined and request-expired kinds (they currently fall back to booked).
11. Checkout km row: "200 km/day" everywhere.
12. Fee label: one name ("Trip fee") across listing, checkout and the Fees and charges page.

When done: redeploy to fedev, re-run the build-png screenshots for the changed screens, add a "W2.1" section to W2-find-and-book/BUILD-NOTES.md (in the main checkout), and stop. Then also do the keyboard-only pass from your open items and list anything you find.
```
