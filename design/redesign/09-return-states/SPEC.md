# Return reminders & late states — app + website (Dec 14)

Designs: `AppTripReturnSoon.png`, `AppTripLate.png`, `AppHostTripLate.png`, `AppNotificationsLate.png`, `WebTripLate.png`, `WebNotificationsLate.png`. These are also on the canvas section "RETURN REMINDERS, LATE NOTICES & TERMS UPDATE (Dec 14)".

Sample values: Amara = guest, Dana = host, 2017 Ford Escape, return 2:30 PM. All numbers come from the booking and `POLICY_COPY` / `RENTAL_POLICY`. Never hard-code them.

## Guest trip screen (app `ActiveTrip` + website trip page)

### 1. Return soon: from the 2-hour reminder until the return time
- Dark card (#17252A, 22 px corners), replacing today's plain return row.
  - "RETURN BY" label.
  - Return time in Carter One 34 px, then "· 28 min left" (live countdown in minutes, hours + minutes above 60).
  - Teal progress bar for how much of the trip has passed.
  - Line: "Need more time? Extend before 2:30 PM — normal price, no late fee. You have a 30-minute grace period after that." (Use `POLICY_COPY.graceNote` for the grace part.)
- Below it, a white card:
  - Return spot ("Same spot as pickup · Directions", or the drop-off address)
  - Message {host}
- Bottom buttons: End trip (mint), **Extend trip** (teal, primary).

### 2. Inside the grace period (return time → +30 min)
- Same dark card.
- "Return by 2:30 PM · 12 min of grace left".
- The line changes to: "Extend now with no late fee, or return the ride."

### 3. Late: after the grace period
- Orange card (#FFF1E6, border #F7C9A6, 22 px corners).
  - Warning icon + "RETURN TIME PASSED" (#C2410C, caps, 13 px).
  - "34 min late" in Carter One 30 px (live; "1 h 40 min late" above 60).
  - "Your trip ended at 2:30 PM and the grace period is over. Return the ride now, or extend your trip."
- "Your options" card, two rows:
  - **Extend your trip:** "Normal price from 2:30 PM + $20.00 late extension fee + $2.00 processing". Use the quote's `lateExtensionTotal`. Tap opens Extend.
  - **Return the ride now:** "{Host} can add a late return fee: half a day under 2 h late, a full day after that, plus $20.00 and fees". Tap starts checkout/return.
- Small line: "You're never charged both for the same hours."
- Buttons: End trip, **Extend trip**.

## Host trip screen (app `HostBookingDetailsScreen` + website host trip)

### Late: after the grace period, guest not checked out
- Orange card.
  - "NOT RETURNED YET".
  - "{Guest} is 34 min late" (Carter One 30 px, live).
  - "The Escape was due back at 2:30 PM. We've sent {Guest} a late notice."
- Card rows:
  - Message {Guest} ("Usually replies within an hour" only if we have response data; otherwise drop it)
  - Can't reach your guest? → Contact support
- Note (13 px muted): "When you close the trip, a late return fee is filled in for you: half a day if 30 min – 2 h late, a full day after that, plus the $20.00 inconvenience fee. It's only charged if you send it. If {Guest} extends instead, you get the $20.00 late extension fee."
- Buttons: Message {Guest} (mint), **Close trip** (teal).

## Notifications inbox (app + website bell dropdown)
- New rows for the return notices, in the existing inbox style:
  - 40 px icon tile
  - 800 15 px title
  - 13 px subtitle
  - time on the right
  - unread dot
- Icons: clock on mint (#DEF2F1 / #2B7A78) for reminders; warning on orange (#FFF1E6 / #C2410C) for the late notice.
- Rows:
  - "Your trip ends in 2 hours" — "Return by 2:30 PM, or extend your trip."
  - "Your trip ends in 30 minutes" — "Extend before 2:30 PM to avoid late fees."
  - "Your return time has passed" — "Return the Escape now or extend your trip. Late fees may apply." (orange icon)
  - Host: "{Guest} hasn't returned your Escape" — "The grace period has ended. You can add a late return fee when you close the trip." (orange icon)
  - "We've updated our Terms" — "See what's new. Applies to bookings from {date}." (document icon)
- Tapping a row opens the trip (or the Terms).

## Rules
- Times use the booking's time zone helpers. No DB-side local-time math.
- The countdown and late timer update every minute. Never show a negative or "0 min left"; switch state instead.
- Grace length, fees and thresholds come from `RENTAL_POLICY` / `POLICY_COPY`.
- Hide the late states for trips booked before the policy effective date (same rule as the short-version late row).
