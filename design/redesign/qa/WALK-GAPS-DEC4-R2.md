# QA re-walk round 2 (Dec 4, on 94ac58e)

Re-walked on the simulator as Guest (Quinn), Section Host and New host (Casey). I didn't tap any money or state-changing buttons.

## Confirmed fixed
- Day counts: request a is 2 days, $116 / host $87. Trip b host is $87. Trip e is $580 − weekly discount $58.
- Trip j shows "Late cancellation · $58.00 kept" on the list.
- Trip p: Payment failed with Pay now / Change card. Visa 0341 shows "Last payment declined". Receipt lines add up.
- Trip g and p times are fixed. No late wording without a fee.
- No-show line for the guest. Breakdown hold.
- Waiting request opens the new screen. Check-in opens 1 h before pickup.
- Pickup passed page. Extension pending page and sheet. "Can't extend" sheet. Finish checkout page.
- Thread lines are written for the reader. The Hosting chip is hidden for non-hosts. Opening a thread marks it read.
- Host side:
  - opens on the Host tab
  - Pickup passed includes trip c, and Return overdue includes trip f
  - "Week 1 paid" and "Extension requested" chips
  - "You can't accept — overlaps…" with Accept disabled
  - agreement copy before check-in
  - Week 1 part appears in Recent payouts
- Empty states: Casey's Trips Host tab, Messages (illustration + Find a ride), No payouts yet, Your rides.
- Recent searches are cleared on sign-out.
- Simulate offline toggles, and the "You're offline" banner shows. Force session expired works.

## Still open
1. **Payout detail is broken.** Trip e → Payout details opens "Week 1 of 2 · $274.05", but it shows:
   - "$0.00 × undefined days" and "You earned $0.00"
   - "Payout ID undefined"
   - timeline rows (Trips ended / Sent / In your bank) with no dates
   Map the week-part transfer into the payout detail model (days in that week, amount, fee, net).
2. **Payouts hero contradicts setup.**
   - The hero says "On the way to your bank · $2,112.60 · Arrives soon", while Photo of your ID is still due and Your rides says "A quick identity check before it can send $2112.60".
   - Stripe sends nothing while requirements are due, whatever was paid before. Rule: if requirements are currently due, the hero says "Held until you finish setup", even if earlier payouts went out.
   - The numbers don't reconcile: $2,112.60 waiting + $551.55 paid in 2026 is more than the $1,675.50 earned (Dec, 14 trips, and earlier months are empty). Waiting must equal earned net minus paid; find what's double-counted (pending week parts? extension totals? no-show/late-cancel kept amounts?).
   - The Your rides banner is missing the comma ($2112.60).
3. **The late-cancel receipt reads backwards.** It shows "Late cancellation · 1 day kept −$58.00", then "Refunded $69.60 ... $69.60". Use:
   - $58 × 2 days $116.00
   - Trip fee $11.60
   - Paid $127.60
   - Kept by Section · 1 day, late cancellation $58.00
   - Refunded to Visa 4242 −$69.60

   Also, the status card says only "Late cancellation". Add: "You cancelled less than 24 h before pickup, so 1 day ($58) was kept."
4. **Free cancellation shows after the deadline.**
   - Trip b says "Free cancellation until Fri, Dec 4, 10 AM" after that time has passed. Trip c says "until Thu, Dec 3".
   - After the deadline, show: "Free cancellation ended Dec 4, 10 AM · cancelling now keeps 1 day ($58)".
   - Hide it after pickup.
5. **Guest list cards don't match their pages:**
   - trip f card still says "End trip" (it should say Finish checkout)
   - trip c card says "Today" (it should say Pickup passed)
   - trip d card has no "Extension requested"
6. **Waiting request page (trip a):**
   - Missing: trip dates/times, pickup address, and "$127.60 held · you're only charged if Section accepts".
   - Remove the Extend, Directions and Agreement buttons and the "Check-in takes about 5 minutes" card. Keep Message + Cancel request.
7. **Extend still shows where it can't apply:** trip f (checkout started, past return) and trip c (before check-in). Hide it. On the blocked Extend sheet, drop "Your host gets a request…" and "We'll hold $0 on your card".
8. **Finish checkout hero:** the subtitle ("…Finish checkout with your host") runs under the clouds.
9. **Host trip e earnings:**
   - "Week 1 paid $274.05" sits inside the math, between the discount and the fee. Move it under You earn as progress: "Week 1 paid $274.05 · Week 2 $117.45 on Sun, Dec 6".
   - Handover says "Thu at Nov 26 at 11:00 AM" and "booked: Thu, Nov 26 at 10:00 AM". Change these to "Thu, Nov 26 at 11:00 AM" and "Booked for 10:00 AM".
10. **Host Upcoming:** Return overdue sits below This week. Put it right after Pickup passed.
11. **Inbox previews** still show the raw system text ("Guest requested a trip extension. Host approval is required."), while the thread shows the per-role line. Use the same function for previews.
12. **No-show receipt:**
    - It says "Charged Dec 6 · late cancellation". Change it to "No-show · 1 day charged".
    - Use the real charge date. Dec 6 is in the future.
13. **Trip p:** the payment-failed block is below the receipt. Add a top banner, "Payment needed · $55.00", with Pay now.
14. **Request screen copy:** "Decline or change the dates". Hosts can't change dates. Use "Decline, or message Quinn about other dates."
15. **Minor:**
    - Payments with no cards still shows "Your default card is used for new trips…".
    - The Host empty illustration is left-aligned.
    - Hide the Upcoming 0 / Past 0 tabs and the "Your rides · 0" row on the empty Host tab.

## Day-count follow-up
Of the 10 bedev bookings still flagged, 5 look like calendar-date counting (exactly 48 h saved as 3 days: 5363f79f, 47a88106; 23.5–25 h saved as 2: 28c73cf1, d0183da4; 48.5 h saved as 3: e67f2b7d). One is undercounted (60179373: 72 h saved as 2). 47a88106 and 5363f79f were created Nov 30 – Dec 1.
- Which code path created them (app checkout API, or a seed/QA script writing saved days directly)?
- Add an API-level test that creates a booking through the real checkout path for 10:00 → 10:00 (48 h) and asserts the PaymentIntent amount equals 2 days + fee.
- Explain 60179373.
