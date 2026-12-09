# 07 · Admin dashboard: SPEC (Dec 8, 2026)

**Michael's decisions (Dec 8):**
- Rebuild the admin in **`apps/admin`** (React 18 + Vite + MUI + React Query, already started) and retire the old `Admin-old` app at admin.rentyourride.ca.
- Sections: **Overview and trips money, Payouts and Stripe, Support and reports, Content and team** (all four).
- **Connect Crisp (live chat), Didit (licences) and Stripe (payouts)** (§11). Help → "Message us" moves into Crisp so all support lands in one inbox, with a record kept in the admin.
- Same Nest API. New admin endpoints are listed under Backend changes and ship to production before the admin.

Reference boards: `reference-html/` (AdminOverview, AdminTrips, AdminTrip, AdminMember, AdminPayouts, AdminSupport, AdminLicences). They're also on the design canvas under "ADMIN DASHBOARD". Look: the RYR tokens (`apps/web/src/styles/tokens.css`): Nunito, teal, Night Road text. The tool is dense and calm, so Carter One is used only for the page title and big numbers. Desktop first (1280–1600 px). It must still be usable on a phone for quick look-ups.

---

## 0. Why: what Claude found on the live admin (Dec 8)

The live admin is the legacy CRA app. It can't be built from source (the deploy script copies the built files from admindev). Problems on production:

1. **Check-in photos are broken.** The trip popup's Check in tab shows broken images, all stamped "December 8th 2026, 8:52 pm". The API (`admin.mapper.ts › mapLifecyclePhotos`) passes raw stored paths and uses `new Date()` when a photo has no time. Photos need real URLs (the same media resolution the website uses) and their real times.
2. **Assisted Bookings** errors with "Cannot GET /v1/admin/leads". `admin/leads` only exists on `feat/assisted-finish-booking` (6 weeks old, 2 commits, never merged). It works on admindev/bedev but not on production.
3. **Validation › Rides** is blank: no rows and no empty state.
4. **Declined and no-show trips never appear.** The Canceled tab asks only for `cancelled`, and `declined` and `no_show` have no tab.
5. **Trips show no money beyond the original price.** Charges (`booking_charge_attempts`), extensions (`booking_extensions`), after-trip charges, breakdown holds and refunds, credits used, and the host payout (parts, transfer, status) are all in the database but not in the admin.
6. **Help-centre "Message us" cases** (`support_cases`) are saved and emailed to support@, but there's no admin view and no handled/not-handled state. Trip reports (`lifecycle.reports`) aren't visible either.
7. **There's no Stripe/payout view.** Hosts' Custom accounts, requirements due, payouts waiting or failed, and flagged payouts (`hostPayoutSupportFlaggedAt`) are all invisible.
8. **The licence queue** shows 16 people stuck in Didit "in review / in progress" (the oldest from Aug 24), with no age, no status and no action.
9. **No overview.** There are no totals for bookings, revenue, payouts or sign-ups, and nothing that needs attention.
10. **Small things:** dates and times run together ("11/7/202612:21 PM"), every sort box says "Please select value", and there's no trip number, total or status column.
11. **Production holds test accounts** created Dec 8 10:00 AM ("Temp Fourohnine", `w5.payout.409…@example.com`). The Members list needs a "Test accounts" filter, and they shouldn't be created on production again.

API admin endpoints that already exist (reuse): `admin/users` (list, `:id`, `:id/bookings/:phase`, `:id/rides`, notes CRUD, block/unblock, verify-email, PATCH, DELETE, `licenses`), `admin/rides` (list, `:id`, verify/unverify/activate/deactivate), `admin/bookings` (`phase/:phase`, `:id`, `:id/breakdown-decline`, `:id/breakdown-refund`, `:id/after-trip-charges/refund`), `admin/articles` (CRUD + cover), `admin/team` (CRUD + photo), `admin/city-requests` (list). Auth: `POST /v1/auth/admin/login`, `POST /v1/auth/refresh` (admin role only).

---

## 1. Layout and navigation

- Left side menu (240 px, Night Road #17252A background, white text, active item a teal pill), with the logo at the top and these items, in order: **Overview, Trips, Members, Listings, Payouts, Support** (badge = open cases + reports), **Licences** (badge = stuck > 48 h), **Content** (Help articles, Team, City requests), **Assisted bookings** (shown only when `GET /v1/admin/leads` answers; hidden on a 404).
- Top bar: global search (members by name, email or phone; trips by trip # `RYR-XXXX` or id; listings by name or plate), the environment chip (**PRODUCTION** in red / **DEV** in teal, from the API origin), and the admin's avatar menu with Log out.
- Page: light-teal background (#EEF8F8), white cards (radius 20, card shadow), a page title in Carter One, and a filter row above each table.
- Tables: sticky header, 52 px rows, hover highlight, the whole row clickable, pagination with "1–25 of 2,471", sortable columns (no "Please select value" box), and one formatted date per cell ("Dec 7, 2026 · 6:00 PM", Winnipeg time).
- Money is always CAD with cents and commas ($2,952.40). Show negative amounts with a minus sign, not brackets.
- **Never show** full card numbers (we don't have them), bank or SIN details (never stored), passwords, or Stripe secret keys. Stripe ids are shown small and copyable, with a "Open in Stripe" link to the dashboard.
- Every admin write goes through a confirm dialog and is recorded in the admin audit log (B11).

## 2. Overview `/`

- Range switch: Today · 7 days · 30 days · This month · custom.
- KPI cards (each with the change vs the previous period):
  - Bookings made
  - Trips on the road now
  - Trips completed
  - Gross booking value (what guests paid)
  - RYR revenue (trip fees + 25% host fee + after-trip RYR share)
  - Host payouts sent
  - Host payouts waiting
  - New members
  - New listings published
  - Licences verified
- Chart: bookings and revenue per day for the range.
- **Needs attention** list, each row linking to the record:
  - Requests expiring within 2 h
  - Returns overdue (past the end and not closed)
  - Returned and waiting for the host's inspection more than 24 h
  - Declined after-trip or extension charges (charge attempt `declined` or `support`)
  - Breakdown holds open
  - Host payouts failed or flagged (`hostPayoutSupportFlaggedAt`, `hostNextPayoutRetryAt`)
  - Hosts with Stripe requirements past due
  - New support cases and trip reports
  - Licences stuck more than 48 h
- Latest activity feed: new bookings, cancellations, new members, new listings.

## 3. Trips `/trips` and `/trips/:id`

**List.**
- Status tabs with counts:
  - Requests (`pending_host`, `awaiting_verification`)
  - Upcoming (`confirmed`)
  - On the road (`checkin_pending`, `active`, `extended`, `extension_pending`, `extension_declined`)
  - Returning / to inspect (`checkout_pending`)
  - Completed
  - Cancelled
  - Declined
  - No-show
  - All
- Filters: date range (pickup), city, host, guest, has-report, payout status.
- Columns: Trip # (`RYR-` + first 4 of the id, the same as the website), Car, Host, Guest, Pickup → Return, Days, Guest total, Status pill, Payout status.

**Detail (two columns).**
- Header: car photo, title, Trip #, status pill, host and guest chips (they link to Members), and "Open in Stripe" (PaymentIntent).
- Left column:
  - **Timeline:** requested, accepted / instant, licence checks, agreement signed (host and guest times), check-in (host and guest), extensions, return, inspection, closed, payout sent, each with its time.
  - **Check-in and return:** photos in the API order (front, driver side, rear, passenger side, front seats, back seats, fuel, odometer, licence front and back), in a grid with a lightbox. Each photo shows who took it and its real time. Readings (fuel, km) at check-in and return, and the difference.
  - **Reports:** issues, note, photos and who reported.
  - **Agreement:** the signed agreement (the same text the guest saw), versions and times.
  - **Messages:** a link to the conversation (read-only view, admin only, B3).
- Right column:
  - **Guest paid:** rate × days, discounts, delivery, extras, trip fee, credits used, total, payment method brand and last 4, and the PaymentIntent status.
  - **Charges:** every `booking_charge_attempts` row (key, amount, status, attempts, time). Refund button where the API supports it (`after-trip-charges/refund`).
  - **Extensions:** each with old end → new end, price, status, charge, and host payout.
  - **Breakdown:** the hold and refund state, with the existing actions (`breakdown-decline`, `breakdown-refund`).
  - **Host payout:** host earnings (subtotal − 25% fee + extras/delivery in full + after-trip share), parts, status, scheduled / sent / failed, transfer id, and the next retry.
  - **Cancellation:** who, when, policy applied (late cancel, no-show), refund amount.
  - **Notifications sent:** the existing `notifyAttempts`.

## 4. Members `/members` and `/members/:id`

**List.**
- Search (name, email, phone).
- Filters: Hosts · Guests · Verified licence · Blocked · Deletion requested · **Test accounts** (`@example.com`, `+test`, `qa-` emails) · Signed up (range).
- Columns: Name + avatar, Email, Phone, Signed up, Trips (as guest), Rides (as host), Licence (Verified / In review / None), Status (Active / Blocked / Deletion requested).

**Profile.**
- Header: avatar, name, member since, verification chips, credits balance, and actions: Block / Unblock, Resend verification email, Delete (with confirm and the reason typed in).
- Tabs:
  - **Overview:** contact (phone, email, address), date of birth, notification settings as on/off, referral code and who referred them, admin notes (existing notes API).
  - **Trips:** guest and host trips, each linking to the trip.
  - **Rides:** the listings, with status.
  - **Payouts** (hosts): Connect account status, requirements, bank last 4, payouts.
  - **Credits:** the `credit_ledger` rows.
  - **Activity:** last sign-in, devices (push tokens: platform and app build only), notifications sent.
- Licence: status, expiry, Didit session id and "Open in Didit" link, the last decision, and "Re-check with Didit" (B8).

## 5. Listings `/listings`

- Filters: status (Draft / Listed / Snoozed / Unpublished, the app's model, not the old Active / Not active), city, type, instant book, smart pricing, host.
- Columns: Photo, Name (tidy Year Make Model), Host, City, Price (or smart range), Status, Trips, Rating, Views (7 days, `listing_views`), Created.
- Detail: photos, the guest listing preview link, every listing setting (price, discounts, km, extras, hours, notice, time between trips, how guests book), calendar (booked and blocked days), trips, and the existing verify/unverify/activate/deactivate actions, relabelled "Hide from search" / "Show in search".

## 6. Payouts `/payouts`

- **Accounts tab:** every host with `stripeConnectAccountId`:
  - Account type (must be **custom**; flag anything else in red)
  - Payouts enabled
  - Requirements currently due / past due (in plain words)
  - Disabled reason
  - Bank last 4
  - Balance waiting
  - Last payout
  - Filters: Needs info · Disabled · Not custom.
- **Payouts tab:** host payouts by trip and extension:
  - Status (scheduled / sent / in bank / failed / flagged)
  - Amount, host, trip, scheduled time, sent time, transfer id
  - Filters by status; failed and flagged first.
- Never show bank or ID numbers. Link out to the Stripe dashboard for anything deeper.

## 7. Support `/support`

- **Cases tab** (`support_cases`):
  - Case #, topic, member, linked trip, created, status (New / In progress / Handled)
  - Detail: message, photos, member and trip links, admin note, status change.
  - The reply happens in Crisp: "Reply in Crisp" opens the case's conversation (§11). Cases from before the switch keep a "Reply by email" link.
- **Trip reports tab:** every `lifecycle.reports` entry: trip, reporter (host/guest), issues, note, photos, time, handled state.

## 8. Licences `/licences`

- Queue of members whose licence isn't verified, by Didit status (In progress / In review / Declined / Expired / Not started-but-booked).
- Columns: name, status, time in this status (age), Didit session link, last Didit update.
- Actions:
  - **Re-check with Didit** (pull the session decision, B8)
  - **Send reminder** (the existing licence reminder email/push, if there is one; otherwise leave it out)

## 9. Content `/content`

This replaces the website's hidden Studio page (`www.rentyourride.ca/studio`, `apps/web/src/pages/StudioPage.tsx`), which edits articles and team today with the same `admin/articles` and `admin/team` endpoints. When Content ships in A3, `/studio` redirects to `admin.rentyourride.ca/content`.

- **Help articles:** list, create, edit (markdown with preview), publish/unpublish, cover upload (existing `admin/articles`).
- **Team:** members of the About page team (existing `admin/team`): name, role, photo, order.
- **City requests:** city, province, email, member, date. Group by city with counts and export to CSV.

## 11. Connections: Crisp, Didit, Stripe (Michael, Dec 8)

The admin joins up the three outside services RYR runs on. Each one stays the place where its own work happens (chats in Crisp, licence images in Didit, bank and ID details in Stripe). The admin shows their status next to RYR's own data, links straight into each, and starts the right follow-up.

**Crisp (live chat), all support in one inbox:**
- **Help → "Message us" moves into Crisp.** When a member sends the form, the API:
  - saves the `support_cases` row as today
  - creates a Crisp conversation
  - sets its meta (email, nickname, phone, subject "Case #1042 · Payments", segments `support-form` + topic)
  - posts the message and the photo links as the member's first message
  - stores the Crisp `session_id` on the case

  Keep the support@ email as a fallback only when the Crisp call fails. The member gets their replies in the Crisp chat on the site or app, and by email if Crisp's email follow-up is on.
- **Admin shows Crisp:**
  - The Support page gets a **Live chat** tab (waiting / unresolved conversations from the Crisp API, newest first, each linking to the conversation in Crisp) and an "Open Crisp inbox" button.
  - Each case shows its Crisp conversation, with "Reply in Crisp".
  - Members get a **Live chat** card (last chat, total and waiting counts, "Open in Crisp", "Message in Crisp"). Match on Crisp people by RYR user id first, then email.
  - The Overview's Needs attention list shows "Crisp chats waiting" with the oldest wait time.
- **"Message in Crisp"** (members, licences, payouts, trips): starts or continues the member's Crisp conversation with an editable ready-made note. Templates:
  - "Finish your licence check to keep your [date] trip"
  - "Stripe needs one more thing before it can send your $[x]"
  - "Your payout was returned by your bank: add a new bank account"
  - "About your trip [RYR-XXXX]"

  It's sent as the operator, logged in the audit log, and appears in Crisp like any other chat.
- **Crisp sees RYR (widget context, website and app):** when signed in, set:
  - `user:email`, `user:nickname` and `user:phone`
  - `session:segments` (`guest` / `host`, `licence-verified` or `licence-pending`, `payouts-paused`)
  - `session:data`: `ryr_user_id`, `role`, `licence` (status), `payouts` (status), `next_trip` (`RYR-XXXX · Dec 12–14 · 2017 Ford Escape`), `admin` (link to `admin.rentyourride.ca/members/<id>`)

  Refresh this on sign-in and when the trip or status changes. Clear it on log out. The website already sets email and nickname, and the app sets id, email and nickname. Turn on Crisp **identity verification** (email signature from the API) so a visitor can't pretend to be someone else.
- **Settings:**
  - API env: `CRISP_WEBSITE_ID`, plus `CRISP_TOKEN_ID` and `CRISP_TOKEN_KEY`. A Crisp **website token** is enough for one workspace; a plugin token also works. Send `Authorization: Basic` + `X-Crisp-Tier`.
  - Never expose the token to the browser.
  - Michael creates the token in Crisp. Cursor must not.

**Didit (licences):**
- The Licences page (board AdminLicences) groups by Needs action, In review, Not finished, Declined, and Expiring in 30 days (from `licenseExpiresAt`). It shows the age in that status, why it matters (a trip is booked soon), and the session.
- **Re-check** calls `DiditService.reconcileUserLicense` (it already exists, and the member's PATCH already uses it). "Open in Didit" opens the session in the Didit console.
- The member profile shows the document type and expiry from the decision, the decline reason in plain words, and the last update.
- "Message" (Crisp) uses the licence templates. Licence images and numbers stay in Didit and are never copied into the admin.
- Overview: licences waiting on Didit more than 48 h, and expiring licences with trips booked after the expiry.

**Stripe (payouts):**
- The Payouts accounts table and host profile use the stored `account.updated` data (the webhook already exists), refreshed from Stripe when opened. Requirements are shown in plain words with the existing `requirementRows()`, and an account that isn't `custom` is flagged.
- The payout detail panel shows what Stripe says (the failure reason in plain words), since when, the amount returned, and the next retry. Actions:
  - **Message in Crisp**
  - **Send "Update bank" / "Finish setup" link** (an account link for an existing Custom account, sent through Crisp)
  - **Open in Stripe**
- A **Recent Stripe events** feed shows payout paid, failed, canceled and account updated (from the webhook; store each event's type, account, amount, status and time in `stripe_events`).
- Bank and ID numbers are never shown. Last 4 only.

## 12. Assisted bookings `/assisted`

Lives on `feat/assisted-finish-booking` (admin leads + "Finish your booking" invites). **Don't show it on production until Michael decides to ship that branch.** The nav item hides when `GET /v1/admin/leads` returns 404. If he ships it, rebase the branch on main, review, and deploy the API first.

---

## Backend changes (admin role only, read-only unless noted; production API before the admin)

- **B1** `GET /v1/admin/overview?from&to`: the KPIs and attention counts in section 2, with the previous-period values. Server time zone America/Winnipeg.
- **B2** `GET /v1/admin/bookings?status=&q=&from=&to=&city=&hostId=&guestId=&hasReport=&payout=&page=&take=&sort=`, adding `declined`, `no_show` and `all`. Row: id, tripNumber, listing title + cover, host, guest, start, end, days, guestTotalCents, status, payoutStatus. Keep `phase/:phase` for now.
- **B3** `GET /v1/admin/bookings/:id/full`: the booking, pricing, charge attempts, extensions, credits used, breakdown, cancellation, host payout (parts, status, transfer, retry), timeline events, photos (resolved URLs + real `createdAt` + `takenBy`), readings, reports, agreement record, notifyAttempts, and conversation id. Plus `GET /v1/admin/conversations/:id/messages` (read-only).
- **B4** `GET /v1/admin/payouts/accounts` (Stripe `accounts.retrieve` for each Connect account, cached 10 min: type, payouts_enabled, requirements.currently_due / past_due / disabled_reason, external account last4 and bank name, balance) and `GET /v1/admin/payouts?status=` (from `lifecycle.hostPayout*` and `booking_extensions.hostPayout*`).
- **B5** Support cases: migration adding `status` ('new' | 'in_progress' | 'handled', default 'new'), `handled_at`, `handled_by_user_id` and `admin_note` to `support_cases`. `GET /v1/admin/support-cases`, `GET :id`, `PATCH :id` (status, note; a write).
- **B6** `GET /v1/admin/reports`: flattened `lifecycle.reports` with booking info. Report handled state is stored on the report (`handledAt`, `handledBy`) via `PATCH /v1/admin/bookings/:id/reports/:reportId` (a write).
- **B7** `GET /v1/admin/rides`: add the app's status model, filters, trips count, rating, 7-day views and cover photo.
- **B8** `POST /v1/admin/users/:id/licence/recheck`: pulls the Didit session decision and updates the licence fields exactly as the webhook would (a write). Add `licenseVerificationUpdatedAt` if it's missing, to show the age.
- **B9** `GET /v1/admin/users`: filters (host, guest, verified, blocked, deletion, test, signup range), with tripsCount, ridesCount and licence status. `GET /v1/admin/users/:id/credits`, plus devices (platform, app build, last seen).
- **B10** Photos: every admin photo field returns a resolved, viewable URL (the same rule as the website's media URLs) and the real time. Fix `mapLifecyclePhotos` so it never uses `new Date()` as a fallback (show no time instead).
- **B11** `admin_audit_log` table (admin user, action, target type and id, before/after JSON, time). Every admin write records a row. `GET /v1/admin/audit?targetId=` feeds a "History" section on members, trips and listings.

- **B12 Crisp:**
  - `CrispService` (REST v1, server-side token).
  - `support/cases` creates the Crisp conversation (§11). `GET /v1/admin/crisp/conversations?state=` (waiting/unresolved) and `GET /v1/admin/users/:id/crisp` (last chat, counts, conversation link).
  - `POST /v1/admin/users/:id/crisp/message` (template + text; a write, audited).
  - `GET /v1/users/me/crisp-signature` (the identity verification signature for the widget).
  - Website and app set the §11 session data.
- **B13 Didit:** `POST /v1/admin/users/:id/licence/recheck` → `reconcileUserLicense`. `GET /v1/admin/licences?group=` (the groups in §11, with age and next trip). Store `licenseVerificationUpdatedAt` and the decline reason when the webhook or a re-check applies a decision.
- **B14 Stripe:**
  - A `stripe_events` table written by the existing webhook for account and payout events.
  - `GET /v1/admin/stripe/events`.
  - `POST /v1/admin/users/:id/payout-link` (an account link for an existing Custom account, returned to send through Crisp; never creates an account).
  - Payout failure reasons in plain words.

All admin endpoints: `@Roles('admin')`, rate-limited, never return password hashes, OTP hashes or tokens.

---

## Build order

- **A1:** shell, auth, Overview (B1), Trips list and detail (B2, B3, B10), Members list and profile (B9), audit log (B11). Deploy to **admindev** (bedev).
  - Before that, save the current legacy admindev build as a rollback tarball in S3, because the production legacy deploy copies from admindev.
- **A2:** Listings (B7), Payouts with Stripe (B4, B14), Licences with Didit (B8, B13).
- **A3:** Support and reports (B5, B6), the Crisp connection (B12: Message us → Crisp, Live chat tab, member card, Message in Crisp, widget context on website and app), Content (articles, team, city requests). Assisted bookings stays hidden unless Michael ships it.
- **A4 (cutover, Michael's OK):**
  1. API first.
  2. Keep the legacy production build as `/var/www/html.prev` on the admin EC2.
  3. Run `npm run admin:deploy:prod` (`apps/admin`).
  4. Do a read-only smoke check on Michael's admin account.
  5. To roll back, restore `.prev`.

## QA checklist (Claude, live on admindev then production)

- [ ] Login rejects non-admins. Refresh keeps you signed in. Log out clears the session.
- [ ] Overview numbers match a manual count for 7 days (bookings, completed, revenue, payouts) on bedev.
- [ ] Every trip status shows in the right tab, including declined and no-show. Counts match.
- [ ] Trip detail money adds up: guest total = charges succeeded − refunds; host payout = the website's "You earned".
- [ ] Check-in and return photos load, with real times and in the right order.
- [ ] Members: search, filters, test-account filter, profile tabs, notes add/edit/delete, block/unblock, all audited.
- [ ] Payouts: account types (all custom), requirements in plain words, failed/flagged payouts listed first.
- [ ] Support: a case sent from the website's Help → Message us appears, can be marked handled, and the note is saved.
- [ ] Licences: ages correct. Re-check updates the status the same way the webhook does.
- [ ] Content: an edit to a help article shows on the website's Help centre. Team and city requests list correctly.
- [ ] No secrets, bank, SIN or full card data anywhere (inspect network responses).
- [ ] Phone width: lists collapse to cards, and detail pages stack.
- [ ] Crisp:
  - Help → Message us creates a Crisp conversation with the case #, email, topic and photos, and stores its session id.
  - The admin Live chat tab and member card show the right counts.
  - Message in Crisp sends as the operator and is audited.
  - The widget shows ryr_user_id, role, licence, payouts, next trip and the admin link.
  - Identity verification is on.
- [ ] Didit: Re-check matches the webhook result. Ages and expiring licences are right. No licence images are in the admin.
- [ ] Stripe: every account type is custom. Requirements are in plain words. A failed payout shows the reason, and the "Update bank" link opens Stripe's form for that host.
