# Answers to the Section 4 review (Dec 2)

These are decisions. Where one disagrees with SPEC.md, this file wins. The same text is appended to SPEC.md under "Answers to the 4-0 review".

**Existing listings and old app builds**
1. **No new behaviour on existing listings until the host saves the new setting.** New columns are nullable. Null means "today's behaviour": no notice check, the whole return day blocked, no hours, trip length from `extras.shortestTrip` / `longestTrip`. The defaults (24 h, 30 min notice, 2 h between trips, smart pricing on) apply only to listings created with the new flow. They also apply when a host saves step 6 / step 4 in Manage a ride.
2. **Keep writing every old key.** That covers `extras.fuel`, `extras.cleaning`, `extras.unlimitedKm`, `extras.advanceNotice`, `extras.shortestTrip`, `extras.longestTrip`, `extras.kmOverageFee`, `delivery_price`, `availability` and `vehicleData`. Add the new `{ enabled, price }` objects beside them. The public DTO allowlist and old builds keep working.
3. **`kmOverageFee` stays in `extras.kmOverageFee`.** Don't add a column.
4. **Delivery.** Keep `delivery_price`. `deliveryEnabled` null = on when the price is above 0.
5. **Vehicle details stay in `vehicleData`.**
6. **Snooze** = `active: false` + `snoozedUntil`. Un-snooze = clear the date + `active: true`. A daily job un-snoozes listings whose date has passed.
7. **Photos.** Add optional `slot` and `order`. The new host order (front, back, driver side, passenger side, front interior, back interior) is for the host listing flow only. Guest and host check-in / return steps in `PhotoShootScreen` stay as they are. Published listings aren't forced to have six slotted photos. Manage a ride shows the guided slots and fills the ones it can.
8. **Your rides stats** come from completed bookings, not `host_trips` / `host_rating`.

**Availability**
9. **Put the one rules function in `apps/api/src/bookings/listing-availability.ts`.** `getBlockedRanges`, checkout, `extensionBounds` and the calendar endpoint all call it. For a listing without the new settings it returns today's whole-day result.
10. **Order matters.** Checkout and extensions must use the new function, and pass the turnover tests, before the calendar shows split days. The calendar shows a split day only for listings with `turnoverMinutes` set. Otherwise it shows the whole return day as booked.
11. **Monthly discount starts at 30 days**, as in `extension-quote.ts`. Build "Monthly · 30+ days" everywhere. The PNGs and screens say 28; build 30. Weekly stays 7+.

**Requests**
12. **Reply deadline.** Store `replyDeadline` on the booking when the request is created: the earlier of created + 8 h and the pickup time. Add a job (every 5 min) that moves `pending_host` past its deadline to the existing expired / cancelled-by-timeout status, releases the guest's authorisation and notifies both. The 2a countdown reads `replyDeadline`. `host-reply-time.ts` stays the public "usually replies in" median. The SPEC's reference to it was wrong.
13. **Decline reason.** Add an optional body `{ reason }` to `POST /bookings/:id/decline`, store `declineReason`, return it only in admin DTOs.
14. **Instant book agreement.** When the host turns instant book on (step 7 or Manage a ride), store `instantBookTermsAcceptedAt` (+ terms version) on the listing. Each instant booking copies it into `hostTermsAcceptedAt` at booking time. Turning instant book off clears it. Turning it on again re-records it.

**Pushes and links**
15. **New push targets in `utils/bookingPushRoute.js`:**
    - host booking request → 2a
    - host extension request → 3a
    - request expired → Trips · Host
    - payout requirement due → 13d
    - listing auto-un-snoozed → Manage a ride

    Other host booking pushes still open `HostBookingDetailsScreen`.

**Smart pricing**
16. **`demandFactor`:**
    - 1.00 on weekdays
    - 1.08 on Fri / Sat / Sun pickups
    - 1.12 on Canadian statutory holidays and the weekend around them (federal + the listing's province)

    Then clamp to min / max. Keep it in one function so it can be tuned later.
17. **"Views this week" counter.** Add a small counter table `listing_views (listing_id, day, count)`, incremented on the public listing detail endpoint (skip the host's own views). Manage a ride sums the last 7 days.

**Stripe**
18. **Existing Express hosts stay on Express. No second account.**
    - They don't see 13a / 13b again.
    - When their account has requirements, 13d shows the rows, and the button opens a Stripe account update link (hosted). We can't collect for Express.
    - Only hosts with no `stripeConnectAccountId` get a Custom account through 13a–13b.
    - Remove the SPEC line about re-entering details to switch.
19. **`tos_acceptance.ip`** comes from the request IP on the server when 13b is submitted, with `date` = now and the checkbox required. Store `stripeTosAcceptedAt` and `stripeTosIp` on the user.
20. **`business_profile`.** MCC `7512` + `product_description` "Renting my vehicle to guests on Rent Your Ride". No `url` (the product description covers it, and drafts have no share URL).
21. **SIN and other requirements** are collected on 13d, rendered from `requirements.currently_due` / `past_due`:
    - SIN: masked field, sent straight to Stripe, never stored
    - ID front / back, and proof of address: file uploads
    - anything else: generic row and field, or the fallback below

    If a requirement has no UI yet, show "Stripe needs more information" with a support link and log it.
22. **Business accounts.** Add a "Your role" block on 13a for Business:
    - title
    - "I own 25% or more" toggle + ownership %
    - "I'm a director / executive" toggles

    Set `relationship` on the representative person. Mark `owners_provided` / `directors_provided` / `executives_provided` when the host confirms there are no others. Any further people Stripe asks for go through 13d.
23. **Payouts pause.** Rent Your Ride carries fees and losses on Custom accounts (Michael's decision to go Custom stands). Payouts pause while anything is past due; the Your rides banner and 13d say so.

**Video, reorder, preview**
24. **Video.** Play with `muted: true` and no unmute control, and store `muted: true`. Skip server-side ffmpeg for now.
25. **Drag to reorder.** Try a Reanimated + Gesture Handler long-press drag first. Only add `react-native-draggable-flatlist` (and rebuild the dev client) if that doesn't work well. Note which in BUILD-NOTES.
26. **Preview** uses a host-only endpoint (`GET /host/listings/:id/preview`) that returns the public listing shape for drafts. Check-in / check-out instructions stay out of `toPublicListingDto` and the preview.
27. **Collect only what Stripe says is due now.**
    - 13a–13b ask for the minimum a Canadian individual needs for the `transfers` capability: name, date of birth, address, email, phone, bank and the agreement. That's the same as today's Get Paid form. Nothing more is collected up front.
    - Don't collect `eventually_due` items early. SIN, ID photos, proof of address and the like are asked for only when Stripe puts them in `currently_due` or `past_due` (incremental onboarding).
    - Request only `transfers` (no `card_payments`): Rent Your Ride charges the guest and transfers to the host.
    - In 4-6, prove it in Stripe test mode. Create a Custom account with only the 13a–13b fields, then log `requirements.currently_due` / `eventually_due` and `payouts_enabled` in BUILD-NOTES. Expected: `currently_due` is empty and payouts are enabled. If Stripe lists anything as currently due, tell me before adding fields.
28. **Stripe's two signup fields (from the answer-27 test, Dec 3).** Stripe still listed `business_profile.url` and `individual.relationship.title` as currently due. Fill both automatically. The host never sees them.
    - `business_profile.url`: use the host's public page on the website if one exists (their profile, or their listing's share URL once published). Otherwise use `https://rentyourride.ca`. Update it to the listing URL when the first listing goes live. Keep `product_description` too.
    - `individual.relationship.title`: "Owner" for individuals. For Business, use the title the host enters in "Your role".
    - Re-run the answer-27 test account with these two set and record the new `requirements` in BUILD-NOTES.md. Continue only if `currently_due` is empty and `payouts_enabled` is true (or only becomes false later through Stripe's normal thresholds).
