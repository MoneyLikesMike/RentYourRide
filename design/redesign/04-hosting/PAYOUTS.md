# Payouts redesign (Section 4 add-on, designed Dec 3)

Reference PNGs: `reference-png/16a`–`16g`. These replace the old `PayoutsDashboardScreen` (yellow chevron, uppercase "PAYOUTS"). Use the shared header, cards, pills and buttons that the rest of the redesign uses.

## Screens
| PNG | Screen | Notes |
|---|---|---|
| 16a-payouts | Payouts | Dark card: money on the way, arrival date and bank, plus next payout and total paid out this year. Earnings by month (bars, tap a month; each month counts trips that **ended** in it, after fees; current month striped as "so far"). Recent payouts with pills (On the way / In your bank / Returned). Timing note. Settings button top right. |
| 16b-payout-detail | Payout detail | Amount and status, timeline (Trips ended → Sent → In your bank), each trip's breakdown (daily rate × days, 25% fee, extras in full), total, statement download, "Payout didn't arrive?" → Help, payout ID. |
| 16c-payouts-setup-needed | Payouts, setup needed | Balance shown as "Waiting for you, held safely". "Finish payout setup" card with the step checklist; it opens the existing **Stripe needs one more thing** screen. Due date line. Empty list reads "Your first payout is next". |
| 16d-payout-returned | Payouts, bank sent it back | Red banner with the bank's reason + "Update bank account". Money shows as waiting; list row says Returned. |
| 16e-payout-settings | Payout settings | Bank account (verified, change). When we pay you: day after each trip (default) or weekly on Mondays. Tax number (needed by Jan 31). GST/HST (optional). Statements (yearly summary, monthly). Your details. |
| 16f-tax-number | Tax number | SIN or business number, what's reported, who sees it. Optional GST/HST. |
| 16g-change-bank | Change bank account | Step 8 bank screen without the step header, empty fields. Saves back to Payouts and resends any returned payout. |

## Data
- Stripe balance for the connected account: `pending`, `available`.
- Payouts list: `amount`, `status`, `arrival_date`, `failure_code` / `failure_message`.
- Trips in a payout: the payout's balance transactions → transfers → booking id from transfer metadata → build the breakdown from the booking (same host-earnings maths as the trip receipt).
- Earnings by month: our bookings (host earnings after fees, by trip end date). Not Stripe.
- Weekly option: connected account `settings.payouts.schedule` = weekly, anchor Monday. Default stays daily.
- Returned payout: `payout.failed` webhook → banner + push to host; after a new bank account is saved, pay the waiting balance again.
- Tax number: send it to Stripe (Platform Tax Reporting, Canada Part XX) if the preview is enabled on the account. Otherwise store it encrypted, show only the last 3 digits, use it only for the CRA summary.
