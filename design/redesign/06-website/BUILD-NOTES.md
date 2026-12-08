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
