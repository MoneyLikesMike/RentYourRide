# Website redesign — build notes

## Design fidelity (Dec 8, 2026)

Match boards exactly per `DESIGN-FIDELITY.md` and `design-fidelity/` side-by-sides. Behaviour, data and copy stay as built.

Shipped to **fedev only** (not production). Claude rechecks every page against its board live before production.

### Backgrounds (`--ui-page`)
- **Full page teal:** Profile hub, auth, checkout, confirmed, check-in (`pageBg="page"` / tinted).
- **88px header strip then white:** other account pages, hosting, host trips, trip detail, messages, list-ride wizard (`pageBg="headerStrip"`).
- **Marketing intro bands:** How it works, Help, Learn, News, Insurance, Terms, Contact; taller heroes on About, Host your ride, Get the app.
- **White:** home, search, listing, guest trips list.

### Global
- Side menu: no card/shadow, dark `#17252A` active pill, icons on every account + hosting item, full hosting nav on host trips.
- Top nav: dark active pill on Trips / Host your ride (Explore keeps light pill).
- List rows: leading icons on Profile Verified + Notification settings.
- Upcoming / Past: solid segmented control (not underline tabs).

### Page layouts (largest board gaps)
- Profile: gradient avatar, Edit profile on the right, licence chevron far right, verified icons.
- Payments: single cards panel with in-card “+ Add a card”; Travel credit + Receipts tiles; mint payouts note.
- Trips empty: `Illustration` (`noRides`) instead of empty mint HeroCanvas box.
- Your rides: List another ride top-right; warning payout banner; 3-column photo grid.
- Host trip: title block without large car photo.
- Automatic messages: 2×2 trigger grid, fill-in chips in preview, saved replies with icon.
- Search: results + map constrained to 1200px.
- About: equal-width value cards with icons; How it works 4-up step cards; Host landing two-column hero + calculator.

Remaining for Claude’s live board pass: Calendar 3-column polish, host trips list card actions closer to WebTripsHost, guest next-trip steps card polish, any leftover marketing spacing vs canvas.

## Design fidelity round 2 (Dec 8, 2026)

Fedev only. Claude’s Dana recheck against the boards.

1. **Marketing teal** — Fixed the intro band so `#EEF8F8` / `--ui-page` paints full-bleed from behind the header through the intro (no `z-index: -1` disappearing act). Heights: How it works ~423px; About ~544px; Host ~688px; Download taller; Help/Learn/News/Insurance/Terms/Contact end below the intro.
2. **About hero photo** — Real host car photo (`/list-ride/examples/front.jpeg`) instead of the empty mint box.
3. **Automatic messages** — Preview-only cards with highlighted fill-ins; editor opens on preview click or Edit; hides on Save/Cancel. Chip row only while editing. “New reply” sits beside Saved replies.
4. **Calendar** — Three columns (ride chips + month card; right: day panel, Coming up, Away for a while); Save top-right; booked days filled teal with guest name; same-day turnover teal/orange; blocked hatched.
5. **Host trips** — Sections Needs your reply / Today · date / On the road (+ later groups); car thumbnails; in-card actions (Review, Check in with guest, Inspect when it’s back).
6. **Guest Trips** — Compact Upcoming/Past pill (not full-width).

## Design fidelity round 3 (Dec 8, 2026)

Fedev only. Small board fixes.

1. **Automatic messages chips** — Preview split *and* chip test include underscores (`{pickup_time}`, `{return_time}`, `{check_in_instructions}`). Round 3 first ship only fixed the split; the chip classifier still used `[a-z]+`, so Dana’s day_before / before_return from `GET /v1/messaging/host-settings` kept raw braces. Unit-tested with those exact strings.
2. **Checkout / Booking confirmed** — Removed the solid white `.ck` panel; checkout cards sit on full `--ui-page` (`#EEF8F8`). Confirmed stays one white result card on the same teal page (WebConfirmed).
3. **Host trips Inspect** — Ready to inspect (already returned) uses **Inspect**; **Inspect when it’s back** stays on Today return / On the road trips still out.
