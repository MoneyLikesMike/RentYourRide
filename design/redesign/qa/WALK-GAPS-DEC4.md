# Full QA walk — gaps (Dec 4, on d77aba6)

I walked these accounts with the QA switcher: Fresh guest (Avery), Guest (Quinn), Section Host, and New host (Casey). I opened trips a–p on both the guest and host side where they are listed. I didn't tap any money or state-changing buttons.

## A. Money and day counts (fix first)
1. **Day count is off by one on some trips.** Request a runs Dec 7 10:00 AM → Dec 9 10:00 AM and is priced "3 days · $58 × 3 = $174" on the guest side. The host side shows the same: "You earn $130.50". 48 hours is 2 days. Trip b (Dec 5–7) shows the same. The Dec 1–3 receipts also say "× 3 days". Walk's Dec 13–15 correctly shows $87 (2 days). Find where the day count rounds up, or counts calendar dates inclusively, and use 24h periods everywhere: quote, booking total, receipts, host earnings.
2. **Trip e host earnings:** "$58 × 10 days" is shown as $522.00, but $58 × 10 = $580. The label and the amount disagree.
3. **Trip j late cancel (RYR-F8DE):** the receipt shows "$58 × 2 days, fee, Refund −$127.60". It hides the kept day. It should show all 3 days, then "Late cancellation · 1 day kept −$63.80 (incl. fee)", then "Refunded $127.60 to Visa 4242". Use the status line "Late cancellation", not "Refunded". The list row also says "Cancelled by you · Refunded"; make it "Late cancellation · $63.80 kept".
4. **A second Dec 4–6 cancelled trip (RYR-0B74) shows a full $191.40 refund.** Check whether this is a stray seed row. If it is the late cancel, the refund is wrong.
5. **After-trip receipts don't add up (trips g and p).** The trip receipt lists "Fuel $40 + $10 = $50", but the total includes a 10% processing fee that isn't listed. Example for p: 191.40 + 50 ≠ 246.40. The After-trip charges screen splits it correctly (Fuel $40, Inconvenience $10, Processing $5 = $55). Use the same lines in both places.
6. **Trip p (declined after-trip charge, card 0341)** shows "Charged · Visa ending 0341 $55" and "Paid Dec 4 · Visa ending 0341". The charge was declined.
   - Show a "Payment failed — update your card" state with a Pay now / change card action.
   - Show a warning badge on Visa 0341 in Payments ("Last payment declined").
7. **Trip g:** late return "17 h 24 min late" but no late fee line (copy elsewhere says late returns add $20). Either charge/show it or don't call it late.

## B. Wrong or missing trip states (guest)
8. **Trip a (request waiting)** opens the old legacy "BOOKING DETAILS" screen. Pickup and drop-off show "—". Route pending requests to the new trip screen, in a "Waiting for Section · reply by 8:31 pm" state with "Cancel request".
9. **Trip b (tomorrow):** Start check-in is available a day early. Allow check-in only from 1h before pickup. Add the pickup time + address block and "Free cancellation until …".
10. **Trip c (pickup passed today, no check-in):** the page says "Your trip starts Dec 4" and offers Cancel trip. Show "Pickup was 10:00 AM · Start check-in" with the late note, plus pickup time and address. Hide Cancel after pickup.
11. **Trip d (extension pending):**
    - Nothing shows the request on the card or page. Add "Extension to Tue Dec 8 requested · waiting for Section · $127.60 held".
    - The Extend sheet shows the raw error "Trip cannot be extended in its current status" while Request extension is still enabled. When a request is already pending, open that state instead.
12. **Trip e Extend sheet:** shows a "0 days · Available until Sun Dec 6" stepper. Replace it with "You can't extend — the car is booked right after your trip", and disable the button.
13. **Trip f (checkout started):**
    - The page says "Trip in progress / Head back when you can · End trip". It should say "Finish checkout" and resume the checkout flow.
    - The card says "Return was due 2 h ago" at 1:54 pm for a 10:00 return. Fix the elapsed time (likely a timezone or UTC offset; see #20).
    - Add the late-return fee warning.
14. **Trip n (no-show) guest side** says "Guest didn't show up". That is host wording. Use "You were marked as a no-show · Were you there? Message us within 24 h".
15. **Trip o (breakdown hold) guest side** looks like a normal completed trip. Show "You reported a breakdown · support is reviewing a refund" and the hold status.
16. **Trip summary times:** trips g and p show "Picked up Dec 4 at 1:24 PM" and "Returned Dec 4 at 1:24 PM" (identical). Use the check-in and checkout photo timestamps, or seed real ones. "Paid Dec 4" appears on trips booked Nov 26–30; it should be the actual charge date.
17. **Messages:** system lines aren't written for the reader. The guest sees "Guest requested a trip extension. Host approval is required." Write per role: "You asked to extend to Dec 8 · waiting for Section" / "Quinn asked to extend to Dec 8". Hide the Hosting filter chip for users with no rides. Quinn shows 61 unread; check that opening a thread marks it read.

## C. Host side (Section Host)
18. **Request a:** Accept is disabled (faded) with only a small grey "Conflicts with Michael's trip" line. Add a clear reason: "You can't accept — it overlaps Michael's Dec 6–8 trip. Decline or change the dates." Also, the guest shouldn't have been able to request dates that overlap a confirmed trip; check the availability check at booking.
19. **Extension request d:** "Conflicts with Quinn's trip" is plain grey text and Approve is still enabled. Block approval, or warn, when it would double-book.
20. **Reply countdown is off by 1 hour:** "Reply in 7 h 29 min" at 2:01 pm for an 8:31 pm deadline (should be 6 h 30 min). Check the timezone handling, same as #13.
21. **Host Upcoming grouping:**
    - Trip c ("Pickup at 10:00 AM · Check in with guest") sits under Today, not Pickup passed.
    - Trip f ("Return at 10:00 AM · Inspect when it's back") isn't flagged as overdue.
    - Use the same "Pickup passed" and "Return overdue" logic as the Michael rows.
22. **On the road cards** don't show the pending extension (d) or the weekly part (e). Add "Extension requested" and "Week 1 paid · next part Dec 6".
23. **Trip e:**
    - The status says "In progress", but the main button is "Finish check-in". Pick one: seed a completed check-in, or show the check-in-incomplete state.
    - The earnings card should list "Week 1 paid $274.05" above "Next part".
24. **"Payout details" on a trip** opens the general Payouts dashboard. It should open that trip's payout detail ("Week 1 of 2 …").
25. **Payouts dashboard:**
    - It says "$1,297.55 waiting — held until Stripe confirms who you are (Photo of your ID)", while Recent payouts shows $277.50 paid Dec 2 and trip e's week 1 part as paid. Make the seed and the copy agree.
    - The week 1 part is missing from Recent payouts.
26. **Pickup-passed trip:** "Rental agreement · Signed at check-in" shows before check-in happened. Use "Signed when the guest checks in".
27. **Trips tab default:** for a user with rides and no guest trips (Section), it opens on the Guest "No trips yet" state. Default to Host when the user hosts and has no guest trips.

## D. Empty and new-user states
28. Trips → Host for a non-host (Avery/Quinn) shows "No requests yet · Update availability". Show only the List your ride empty state. Don't remember the Guest/Host segment across accounts.
29. Messages empty: plain text, with no illustration and no Find a ride button. The "Archived" card shows even when nothing is archived.
30. Your rides empty uses a key icon. Use the 12 illustration from STATES.md.
31. Payouts for a never-listed user shows the $0.00 dashboard and "Finish payout setup 0 of 3". Use state 13 "No payouts yet / List your ride".
32. The phone verification sheet shows "+12045550111". Format it as "(204) 555-0111".
33. The "Earn with your ride" screen says "Hosts in Winnipeg with an SUV like yours" and "2017 SUV" to Casey, who has no car. Use generic copy when no vehicle is known.

## E. Cross-account and layout
34. Recent searches and "Where to? Brandon · Dec 4–11" carry across sign-out and across accounts. Clear them on sign-out, or store them per user.
35. Titles are clipped under the header on "Forgot your password?", "Earn with your ride" and "Which ride is it?". Add top padding below the header.
36. VIN step illustration: a dark bar covers the top of the VIN plate.
37. Welcome illustration: a stray white dot on the edge.

## F. Dev tools
38. "Simulate offline" in the QA menu wouldn't toggle from simulator taps. Make the whole row a Pressable that flips the value, then confirm the offline banner and the full-screen offline state.
39. "Force session expired" works ("Please log in again").

## Not verified
- Notification pre-prompt: simctl can't reset notifications. Check it on a fresh install.
