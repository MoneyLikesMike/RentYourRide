# Payouts: rules and screens (from the Dec 3–4 payouts redesign; app PNGs 16a–16g)

## Screens
1. **Payouts:**
   - a dark card: money on the way, arrival date and bank, plus the next payout and the total paid out this year;
   - an earnings-by-month chart. Click a month to see it. Each month counts trips that ended in it, after fees. The current month is striped as "so far";
   - recent payouts with status pills (On the way / In your bank);
   - a line explaining timing;
   - the settings button.
2. **Payout detail:**
   - the amount and status;
   - a timeline: Trips ended → Sent → In your bank;
   - each trip's breakdown: daily rate × days, 25% fee, extras paid in full;
   - the payout total;
   - a statement download (only if available);
   - "Payout didn't arrive?";
   - the payout ID.
3. **Setup needed:** $450 shown as "Waiting for you, held safely", and a "Finish payout setup" card with 2 of 3 steps done (ID photo needed) that leads to "Stripe needs one more thing". Due-date line. Empty recent payouts read "Your first payout is next".
4. **Bank sent it back:** a red banner with the bank's reason and "Update bank account". The money shows as waiting, and the list row says Returned.
5. **Payout settings:**
   - bank account (verified, change);
   - when we pay you: the day after each trip, or weekly on Mondays;
   - tax number (needed by Jan 31);
   - GST/HST number (optional);
   - statements (yearly summary, monthly);
   - your details.
6. **Tax number:** SIN or business number; what gets reported; who sees it; why we ask; optional GST/HST.
7. **Change bank account:** the step 8 bank screen without the step header, with empty fields. It saves back to Payouts and resends any returned payout.

Your rides links "Payouts ›" to the dashboard, and the payout banner goes to "Stripe needs one more thing".

## When hosts get paid (decided Dec 4)
- Each trip is paid as soon as it ends (checkout done, or the trip is closed), not at check-in.
- Trips longer than 7 days are paid weekly. Each finished 7-day block is paid when it ends, and the rest is paid when the trip ends.
- No extra hold on a host's first payout.
- Late cancels and no-shows still pay right away. After-trip charges keep their own transfers.
- The Payout settings choice "day after each trip / weekly on Mondays" is Stripe's bank payout schedule. It's separate from when we send the money to Stripe.
- Keep the weekly payout option.

## Data
- Stripe balance: `pending` and `available`.
- Payouts: `status`, `arrival_date`, `failure_code` / `failure_message`, `amount`.
- Each payout's trips come from the payout's balance transactions: map transfers → bookings with transfer metadata (booking id).
- Earnings by month come from bookings that ended (host earnings after fees), not from Stripe.
- Weekly option: the Custom account's `settings.payouts.schedule` (weekly, anchor Monday). The default stays daily.
- A returned payout comes from the `payout.failed` webhook. Show the banner and push to the host. After a new bank is added, send the waiting balance again.

The app already uses `GET /v1/payouts/summary` and related endpoints for all of this. Use the same calls.

## Tax number (CRA Part XX)
- Rent Your Ride must collect each host's TIN (SIN, or BN for a business), date of birth and address. It reports yearly earnings to the CRA by Jan 31 and gives each host the same information.
- Preferred route: Stripe's Platform Tax Reporting (the number goes to Stripe, not our database). Fallback: store it encrypted, show the last 3 digits only, and use it only for the CRA report.
- Send it the way the app does. The website never logs it or keeps it in the browser.
