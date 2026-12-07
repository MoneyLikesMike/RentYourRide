# Website — plan (Dec 6, 2026)

**Goal:** rentyourride.ca does everything the app does, in the redesigned look, on desktop and phone browsers.

**Today:** `apps/web` (Vite + React + TypeScript) is live at app.rentyourride.ca in the old design. It already has login, search, listing, checkout, trips, messages, profile, your rides, list your ride, payouts and marketing pages. rentyourride.ca / .com (and www) still point to Wix.

## Decisions (Michael, Dec 6)
1. **Launch in stages.** Rebuild section by section, like the app. Switch rentyourride.ca over after Stage 1 (W1–W4 + marketing pages); hosting and account follow in Stage 2.
2. **Check-in and return photos work in phone browsers.** Guided photos use the phone camera in mobile Safari / Chrome. Desktop shows a QR code to continue on the phone (browser or app). This replaces the Nov 27 "check-in is app only" decision for the website.
3. **Branch (Dec 6):** redesign work lives on `web-redesign` and deploys to fedev only. Stage 1 goes live all at once, around the domain switch. Urgent live fixes keep shipping from `main`.
4. **After the W0 review (Dec 6):**
   - The main address is **rentyourride.ca**. www, app. and rentyourride.com all redirect there with a 301 that keeps the path.
   - Keep the Crisp live chat, without "24/7".
   - The legal name everywhere is **RentYourRide Ltd.**
   - The live-site bugs PARITY.md found are fixed inside the redesign sections, not separately on `main` (see "Live bugs folded in").
   - No analytics consent banner; the Privacy Policy describes analytics.
   - Web Apple Pay / Google Pay come later.
   - Check-in photo slots stay a client rule for now, because older app builds are still in use.
5. **Designs:** use the website boards already on the design canvas, plus new boards for everything the app gained since Nov 27.

## Ground rules
- **Same product as the app.** Same API (bedev for fedev, backend for production), same rules, same copy (guests, hosts, rides). No web-only business logic: if the app calls an endpoint for something, the website calls the same one. If the website needs an endpoint the app doesn't have, write it under "Backend changes" in that section's SPEC.
- **Tokens:** `design/redesign/theme.js` becomes CSS variables in `apps/web` (light and dark from `prefers-color-scheme`). Carter One for titles and prices only, Nunito for everything else, every button and chip a capsule, teal buttons, yellow for highlights only.
- **Layout:**
  - Desktop (≥ 1024 px) follows the Web boards (1440 frame, content max 1200).
  - Phone (< 768 px) follows the app boards (390 frame): same layouts and components as the app, with the floating glass pill tab bar (Explore, Trips, Messages, Profile) for signed-in people. Tablets get the desktop layout with narrower columns.
  - The floating glass header (logo, Explore, Trips, Host your ride, messages, avatar) is the desktop nav.
- **Shared art and motion:** road scene from `01-get-started/road-scene/roadScene.web.js` (day and night), the state illustration family, the motion guide on the canvas. Respect `prefers-reduced-motion`.
- **URLs:** keep today's paths where they work (`/find-your-car/:listingId`, `/profile/trips/...`, `/i/:code`, `/terms-conditions`), so links already in emails, texts and the app keep working. If a path is renamed, add a redirect.
- **Process:** same loop as the app. Claude writes each section's SPEC, reference PNGs and HTML in `06-website/Wn-*/`. Cursor builds it in `apps/web`, compares with the PNGs (desktop and phone, light and dark), writes `BUILD-NOTES.md`, and deploys to fedev for review. Production deploys only with Michael's say-so.

## Stage 1 — then switch rentyourride.ca over
| Section | What | Canvas boards today | New boards needed |
|---|---|---|---|
| **W1 · Homepage & get started** | Homepage (road scene hero, search, how it works, cities, host CTA), sign up (Apple / Google / email + terms checkbox), log in, verify phone, verify email, forgot / reset password, "finishing sign-up" resume | Main (+Day/Night), WebSignup, WebLogin, WebPhoneVerify, WebAccountStates | Terms sheet for new Apple/Google users (web), reset states (from app) |
| **W2 · Find & book** | Search (list + map), filters panel, dates, listing, review and request (extras, delivery, discounts, km, travel credit, Stripe card), request sent / request saved (licence check) / instant book confirmed, licence verify (Didit) | WebSearch, WebListing, WebCheckout, WebConfirmed, WebVerify | Desktop filters panel, dates popover, request saved + instant booked (web), city not served, dates just booked / declined / expired (web) |
| **W3 · Trips** | Trips list (guest / host), trip detail (upcoming, in progress, past + receipt), **check-in and return on phone browsers** (guided photos + agreement signing), desktop QR handoff, extend trip (+ states), end trip, review, after-trip charges, cancel (refund preview), trip ending soon. Host: booking request accept / decline, booking details, return inspection + charges, report an issue, review the guest | WebTrips, WebCheckIn (to revise), WebTripChanges | Most of the trip detail and host trip screens for desktop; phone-browser check-in reuses the app boards |
| **W4 · Messages** | Inbox (needs a reply, upcoming, by month, archived, search), thread (trip banner, photos, location, read receipts, quick replies, pay-outside tip, menu: mute / archive / report / block) | WebMessages | Thread details for desktop |
| **Marketing pages** | About, How it works, Learn, News + articles, Insurance, FAQ, Terms, Contact, Download, invite landing (`/i/:code`), 404 | Main (style) | Light page template + 404 |

**Cutover checklist (after Stage 1 passes on fedev and app.rentyourride.ca):**
- ALB host rules and an issued ACM cert for rentyourride.ca, www, rentyourride.com, www (already planned in `apps/web/WEB_DEPLOY.md`), then DNS off Wix.
- 301 redirects for old Wix URLs (pages and blog posts) and for app.rentyourride.ca → rentyourride.ca once the apex is live (keep app.rentyourride.ca working for old links).
- Apple / Google sign-in return URLs, the Didit callback, API CORS, and password reset / email verify links updated for the new domain.
- Stripe live key, analytics, sitemap, robots.txt, page titles and Open Graph images (shared listing links show the car photo).
- The app's Terms / Privacy links (`app.rentyourride.ca/terms-conditions?...`) keep working.

## Stage 2
| Section | What | Canvas boards today | New boards needed |
|---|---|---|---|
| **W5 · Hosting** | List your ride (side-rail wizard), your rides, manage a ride, host calendar (blocked days, same-day turnover), hours and notice, price + smart pricing, extras and delivery, how guests book, verify before publish, preview, you're live. Payouts: Stripe Custom setup, dashboard, payout detail, settings, tax number, change bank, setup needed, returned payout. Automatic messages and saved replies | WebListRide, WebYourRides, WebPayouts | Manage a ride, calendar, payouts dashboard and its states, auto messages (desktop) |
| **W6 · Account** | Profile, public profile, personal info, login and security (email, phone, password, Apple-only, log out, delete), payments (cards, default, remove, can't remove), travel credit, invite friends (share, your invites, friend landing, credit earned), favourites, notifications inbox + settings, help centre (search, this trip, accident or breakdown, topics, article, message us, sent) | WebProfile, WebEditProfile, WebPayment, WebAccountStates, WebEmptyStates, WebErrorStates | Help centre, notifications, invites and credit, favourites (desktop) |

## Design boards (canvas)
- **Website, part 1** (first website section): homepage, sign up, log in, verify phone, licence check, search, listing, checkout, request sent, trips, check-in (now a QR code to continue on your phone), profile, personal info, payments, messages, list your ride, your rides, payouts, and the account, empty, error and trip-change state boards.
- **Website, part 2** (Dec 6, below Day & Night): 55 boards that add everything the app gained.
  1. Sign up and book: auth states, search popovers, all filters, booking states.
  2. Trips: upcoming, in progress, past with receipt, guest past list, rental agreement, trip actions. Plus phone-browser check-in: start, guided photo, sign, trip started, end trip.
  3. Messages: inbox and thread, chat states.
  4. Hosting: landing with earnings calculator, the 8-step wizard plus every step, finish and go live, your rides, manage a ride, calendar, automatic messages.
  5. Hosting: host trips list, booking request, booking details, return inspection, host trip states, payouts dashboard, payout states.
  6. Account: personal info, public profile, login and security plus dialogs, payments plus card states, travel credit, invites (page, share, landing), favourites, notifications inbox and settings, help centre plus pages.
  7. Marketing: how it works, about, protection and insurance, terms and policies hub, fees and charges, news, contact, get the app.
- Where a part 2 board replaces a part 1 board, build part 2: WebRides replaces WebYourRides, WebPayoutsDash plus WebPayoutStates replace WebPayouts, WebInbox replaces WebMessages, WebPersonalInfo replaces WebEditProfile, and WebListWizard plus WebListSteps replace the 5-step WebListRide. The header gains a notifications bell. Account pages use the new side list (Profile, Personal info, Login and security, Payments, Travel credit, Notifications, Favourites, Invite friends, Help). Hosting pages use their own side list (Your rides, Requests and trips, Calendar, Payouts, Automatic messages).
- Page and policy copy: `CONTENT.md`.

## Live bugs folded in (from PARITY.md section 6)
| Bug | Fixed in |
|---|---|
| Sign-up doesn't send `acceptedTerms`; no terms checkbox | W1 |
| Invite codes never applied (`applyReferralCode` unused); web must accept `/i/<code>` | W1 (sign-up) |
| Emails link to `/list-your-ride`; hard-coded `bedev` host in `payouts.service.ts`; `PUBLIC_WEB_ORIGIN` = canonical | W1 |
| "Booking confirmed" shown for `awaiting_verification`; search ignores dates; filters do nothing | W2 |
| Trips list hides saved requests | W3 |
| Old refund / payout / "24/7" copy on Insurance, FAQ, Contact, Learn, Checkout, News | Marketing pages (Stage 1) |
| Payout setup never sends `tosAccepted` / `businessType` | W5 |
| Remove photo and linked Apple / Google rows | W6 |

Until those sections ship, these stay broken on the live site (most importantly: web-only hosts can't finish payout setup, and invites from the website don't give credit). The app is unaffected.

## Still needed from Michael before the domain switch
- The list of old Wix page and blog URLs, for the 301 redirects (Wix dashboard → Pages and Blog, or the sitemap at rentyourride.ca/sitemap.xml opened in a browser).
- The registrar (GoDaddy) DNS change, and the Apple, Google (OAuth and Maps key), Didit and Crisp domain settings listed in PARITY.md section 4.

## Website-only questions (W0 answers these)
- Apple sign-in on the web (Services ID, return URLs) and Google Identity Services: what exists and what each domain needs.
- How the web keeps the session (cookie vs stored token) and what changes on the new domain.
- Camera capture in phone browsers for check-in / return: `getUserMedia` with the stencil overlay, falling back to `<input type="file" accept="image/*" capture="environment">`; upload through the same endpoints as the app.
- Live chat updates on the web (same mechanism as the app?).
- Notifications: the website has no push for now; email and SMS settings apply. (Web Push could come later.)
- SEO: the site is a single-page app. Marketing and listing pages need pre-rendered HTML (titles, descriptions, Open Graph) to rank and to preview well when shared.
