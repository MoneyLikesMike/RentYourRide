# Website content — pages and policies (Dec 6, 2026)

**Rule:** keep the old site's wording where it is still true, and use the app's newer rules wherever they differ. The old site's copy already lives in `apps/web/src/content/*.ts` and the marketing pages in `apps/web/src/pages/`. The app's rules come from the app SPECs, the rental agreement and `05-account/HELP-ARTICLES.md`. The design boards (canvas → WEBSITE PART 2, row 7) show the layout and the new copy.

## Pages and where their copy comes from
| Page (board) | Source | Changes |
|---|---|---|
| Homepage (Main, MainDay, MainDark) | Live-site copy, used selectively | New layout, not the old site's. Sections:
  - Hero search, then Near you, Best value this week and New hosts. Every ride uses the app's listing card: full photo, instant-book badge, heart, glass price pill.
  - Guests: three steps on the left. Each step's progress bar fills while a phone on the right plays the step on a 15 s loop: search results coming in, booking with a confirmation toast, then the check-in camera drawing the car outline.
  - Hosts: the same layout, with a browser window. Photos drop into the listing and the smart-pricing handle slides; a request is accepted and changes to Booked; the payout bars grow.
  - "Don't worry, we've got you covered": a shield draws over a car while four proof points orbit it, plus four stats (10 photos, 8 photos, $200k liability, 48 h).
  - Rent a ride / List your ride: two photo cards, plus the app download band.
  - App Store reviews in two rows scrolling in opposite directions.
  - Removed: the "Canada's next peer-to-peer" band.
  - Copy fixes: listing takes about 15 min; payouts arrive the day after the trip; no 24/7 support claim.
  - Under reduced motion, only the first scene of each loop shows. |
| How it works (WebHowItWorks) | `HowItWorksPage.tsx` steps | Rewritten as 4 guest and 4 host steps. Adds the 10% trip fee, hosts keep 75%, 24 h free cancellation, and check-in on phone browsers. |
| About (WebAbout) | `AboutPage.tsx` | Same mission and story, tightened. "Built in Winnipeg, serving Manitoba and Saskatchewan." |
| Protection and insurance (WebInsurance) | `InsurancePage.tsx`, `damagePolicyContent.ts`, `drivingParkingTicketsPolicyContent.ts` | Keep Udrive details: $50,000 vehicle value, $200,000 liability, $500 (MB) / $700 (SK) deductible, MPI claims. **Remove the old cancellation answer (50% refund).** It now links to the cancellation policy. Minimum age 18 (host can set higher). |
| Help centre (WebHelp, WebHelpStates) | `HELP-ARTICLES.md` (app studio) replaces `helpCenter.ts` | Same articles as the app. |
| Learn (WebLearn) | `LearnPage.tsx` | Kept, like the old site: guides, FAQ and insurance cards, guest and host guides, 8 FAQ answers updated to the app's rules, and a link to the Help centre. Stays at `/learn`. |
| Terms and policies hub (WebPolicies) | `termsOfServiceContent.ts`, `privacyPolicyContent.ts`, the policy files | One page with a side list. Keep `/terms-conditions?section=…` working; the app links there. |
| Fees and charges (WebPolicyFees) | **New page** | Every fee in one place (below). Add section `fees` to the terms page. |
| News (WebNews) | `newsFeed.ts`, `newsUpdates.ts` | **Live chat:** keep Crisp (Michael, Dec 6). The news item stays, without "24/7". Add new-website, iPhone, smart pricing, invites and payouts items. |
| Contact (WebContact) | `ContactPage.tsx` | Help centre, Message us, email support@rentyourride.ca, phone 204-977-7677 for trips happening now. Live chat (Crisp) stays, with "we reply as soon as we can" and no "24/7". |
| Get the app (WebDownload) | `DownloadPage.tsx` | QR code plus both stores. |
| Invite landing `/i/:code` (WebInviteLanding) | App invite copy | $25 off the first trip, credit added at sign-up, new accounts only. |
| 404 | Errors & system board | — |

## Policy updates (old site → app rules)
Update these content files so the website, the app and the agreement say the same thing.

1. **Late returns** (`additionalUsagePolicyContent.ts`, and Terms 9 if it mentions late fees): old copy is "$20 plus the cost of additional hours". New, matching the agreement: there is a 30-minute grace period. A return 30 min to 1 h 59 min late is charged half the trip's average daily rate. A return 2 h or more late is charged the full average daily rate. Either way the guest also pays the trip fee, a $20 inconvenience fee (to the host) and the processing fee.
2. **Cleaning, smoking and pets** (`vehicleCleaningPolicyContent.ts`): old copy has $50 / $100 / $150 levels. New: cleaning is a flat $150 with a photo, plus a $10 inconvenience fee and the processing fee. Smoking or pets is the same: $150 plus $10. Keep the descriptions of clean vs dirty as guidance for hosts. Remove the three price levels.
3. **Fuel**: the refuel cost to the pickup level (using the host's refuel price) plus a $10 inconvenience fee and the processing fee. With prepaid fuel there's no charge.
4. **Kilometres**: the daily allowance × days. Extra km × the listing's rate (default $0.25), charged after the trip from the odometer photos, and only if the host chooses. With unlimited km there's no charge.
5. **Improper return**: $50 plus the processing fee, if the car is returned to the wrong spot or abandoned, or the guest stops responding.
6. **Tickets and tolls** (`drivingParkingTicketsPolicyContent.ts`): keep the policy. Add the $10 inconvenience fee from the agreement. Rename "Reimbursement tool" to "after-trip charges" everywhere (also in `outOfAppPolicyContent.ts`). Keep the 90 days for hosts to send a ticket. Change the guest's dispute window to "ask for help within 48 hours of a charge", to match the app's after-trip charges. (Check: the old 72-hour window is in this file only.)
7. **Processing fee**: 10% of after-trip charges. Add it to the fees page and to Terms 5.
8. **Fees** (Terms 5, `helpCenter` "What fees will I pay?"): the guest trip fee is 10% of the trip price after any discount, and it's refunded on cancellation. The host fee is 25% of the daily rate. Extras, delivery and after-trip charges go to the host in full.
9. **Payouts** (Insurance FAQ "up to five business days"): change to "the day after each trip ends, through Stripe; banks usually show it 2 business days later." Hosts can choose weekly payouts on Mondays.
10. **Taxes** (help "How do taxes work?"): we send hosts and the CRA a yearly earnings summary, and hosts add a SIN or business number (GST/HST if registered) in Payout settings.
11. **Booking times** (`bookingTimeRulesContent.ts`): update the notice options to Right away, 30 min, 1 h, 3 h, 12 h, 1 day and 2 days. Instant book is a separate setting from notice. The host has 8 hours to reply to a request (or until pickup if that's sooner). Time between trips is set by the host (default 1 hour) and allows same-day turnover. Keep the 24-hour-day charging rules and the extension response table.
12. **Cancellation** (`cancelationPolicyContent.ts`): already matches the app (Dec 6). Add the extension hold line. If the host cancels: full refund to the guest; the host may pay a cancellation fee and the listing may get an automated review.
13. **Travel credit and invites** (new section in Terms or the fees page): give $25, get $25. Credit pays the trip price, not the trip fee, deposits or after-trip charges. It can't be cashed out, doesn't expire while the account is open, and comes back if a trip is cancelled. One welcome credit per new account.
14. **Reviews** (Terms 10): reviews are shared when both people have reviewed, or after 14 days.
15. **Payments outside the app** (`outOfAppPolicyContent.ts`): keep. It matches the chat safety tip. Remove the duplicate "Deposits" bullet.
16. **Licence verification**: done by Didit. For cards, the cardholder name must match the licence (already in booking rules). Apple Pay and Google Pay don't need this.
17. **Privacy Policy**: keep. Add Didit (ID checks), Stripe (payments and payouts) and the CRA reporting as named third parties if they aren't already. Add that the website asks for camera and location permission only when needed (check-in photos, sharing a location in chat).

All "Last updated" lines change to the date the edits ship.

## Extra fixes from PARITY.md section 5 (apply with the policy edits)
- Legal name: **RentYourRide Ltd.** everywhere. The Privacy Policy currently says "Mobi Ride Share Ltd.".
- Remove "24/7": `CheckoutPage.tsx`, `ContactPage.tsx`, `LearnPage.tsx`, `newsUpdates.ts`. Keep the App Store review quote as it is.
- Remove security deposits (the app charges none): Terms 161, 269, 291.
- Remove PayPal and Facebook: the PayPal tab in `AddPaymentMethodModal`, Terms 75 and 414, and the Facebook row in Account settings.
- Use guest / host, not renter / owner / driver / customer, everywhere the report lists. Remove "Additional Driver" and "Schedule A". Additional drivers aren't supported, and the agreement is signed in the app or on the website.
- Booking timing: payment is taken when the host accepts (or at instant book), not on the trip day. Payouts go out the day after the trip ends, not after check-in. Notice options match the app.
- Check-in happens "on your phone, in the app or the browser", not "on the app" only.
- "Car" and Winnipeg-only copy becomes "ride" and Manitoba / Saskatchewan where it describes the whole service.
- Homepage claims kept from the live site: 24,000+ community, hosts earn up to $600 a month, up to 35% less than the rental counter. Listing takes about 15 minutes, not 5. Learn and help copy says "8 steps", not "five steps".
