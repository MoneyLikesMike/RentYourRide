# W1 · Foundation, homepage and get started (website)

**Branch:** all redesign work happens on `web-redesign`, made from `main`. Deploy it to **fedev only** (`npm run web:deploy:testing`). Nothing from this branch goes to production until Stage 1 (W1–W4 and the marketing pages) is signed off. Urgent fixes to the live site still go from `main` as usual. Merge `main` into `web-redesign` regularly.

**Boards** (canvas "Rent Your Ride — Redesign Concepts"):
- Homepage: Main, MainDay, MainDark.
- Sign up, Log in, Verify phone, First booking · licence check.
- Sign up & log in — more states (WebAuthStates).
- Account & security states, and Errors & system (404, offline, something went wrong, session expired).

The source of each board is in `reference-html/` (inline styles = exact sizes, colours and copy). Images there point at canvas uploads; use the repo's own car photos and logo. Copy rules: `../CONTENT.md`.

## 1. Foundation (build first; every later section uses it)
- **Tokens:** `src/styles/tokens.css` with CSS variables copied from `design/redesign/theme.js` (`light` and `dark`, palette, radius, shadows), switched by `@media (prefers-color-scheme: dark)`. No hard-coded colours in redesigned components.
- **Fonts:**
  - Carter One (titles and prices only, never under 16 px) and Nunito 400/600/700/800.
  - Self-host them as woff2 in `public/fonts` with `font-display: swap`.
- **Motion:** `src/styles/motion.css`.
  - The board classes: `rise`, `press`, `lift`, `hl` (yellow highlight sweep).
  - The scroll reveal: `.rv`, `.rv2` and `.rv3` use `animation-timeline: view()`. Where that isn't supported, show the end state.
  - `prefers-reduced-motion` stops every loop and shows final frames. Reuse the existing `MotionObserver` only if it adds something.
- **Layout:** content max 1200 px with 32 px side padding. Breakpoints: desktop ≥ 1024, tablet 768–1023, phone < 768.
  - Phone layouts follow the app boards.
  - Signed-in people on phones get the floating glass tab bar (Explore, Trips, Messages, Profile).
- **Components** in `src/components/ui/` (TypeScript, one file each, no new UI library):

| Component | Props |
|---|---|
| `Button` | `variant` (primary / secondary / dark / ghost / danger / white / link), `size` (md 52 / sm 44), `icon`, `full`, `loading`, `disabled`, `href` or `onClick` |
| `IconButton` | — |
| `TextField` | label above the field, `hint`, `error`, `right` slot, `multiline`, password eye |
| `CodeInput` | 6 boxes |
| `Checkbox` | — |
| `Toggle` | — |
| `Radio` | the card style |
| `Chip` / `ChipGroup` | — |
| `Segmented` | — |
| `Card` | — |
| `ListGroup` + `ListRow` | `icon`, `title`, `sub`, `right`, `chevron` |
| `Pill` | tones: mint / yellow / grey / red / dark |
| `Note` | tones: info / warning / error |
| `Dialog` | a centred modal on desktop, a bottom sheet on phones |
| `Toast` | — |
| `Avatar` | — |
| `Skeleton` | — |
| `StateScreen` | illustration, title, text, actions |
| `ListingCard` | the app's card: full-bleed photo, gradient, glass instant-book badge or "New" label, heart, title and sub, glass price pill |
| `SiteHeader` | floating glass capsule. Signed out: Log in + Sign up. Signed in: bell with an unread dot, messages, avatar. Nav: Explore, Trips, Host your ride |
| `SiteFooter` | four columns (Rent, Host, Company with Learn, Policies) plus email and phone |
| `PageShell` | — |
| `SideNav` | for account and hosting pages |
| `TabBar` | phones only |

- **State illustrations:** port the animated SVGs from the board sources (and `01-get-started/illustrations`) into `src/components/illustrations/` and reuse them in `StateScreen`.
- **Studio page:** add a hidden route `/dev/ui` that shows every component in light and dark. I review it on fedev before the pages.

## 2. Homepage (Main boards)
Sections in order:
1. **Hero.** The animated background is in the board's script; port it to a `<canvas>` component that pauses when off screen and under reduced motion. Then the headline and the search bar (Where · Pick up · Return · Search). The Where dropdown and dates pop-up come in W2. Until then, keep today's `PlacesAutocomplete` and the date and time pickers working inside the new bar.
2. **Near you, Best value this week, New hosts.** Use the data `HomeDiscoveryStrips` already loads, rendered with `ListingCard`, 4 per row (horizontal scroll on phones).
3. **Guest showcase.** Three steps; each step's progress bar fills over 5 s. A phone on the right plays the matching scene on one 15 s CSS timeline:
   - search results appear;
   - "Book instantly" is pressed and a "You're booked!" toast appears;
   - the check-in camera draws the car outline, the scan line sweeps, the shutter flashes.
   
   Keep the `@keyframes sc-*` from the board as they are. Under reduced motion only scene 1 shows. Buttons: Find a ride, See how it works (opens the existing how-it-works video in a `Dialog`).
4. **Host showcase.** Same idea with a browser frame: photos drop in and the smart-pricing handle slides; Amara's request is accepted and turns to Booked; payout bars grow. Buttons: List your ride, Earnings calculator.
5. **"Don't worry, we've got you covered".** The shield draws over the car, four proof points orbit it, plus four stat tiles. Link to `/insurance`.
6. **Rent a ride / List your ride** photo cards, then the app band (store badges and QR code). **List your ride** goes through the existing auth-gated route.
7. **Reviews.** Two marquee rows from `content/appStoreReviews.ts`, paused on hover.
8. **Footer.**

Keep the SEO from `PageMeta`/`HOME_SEO`. Light and dark both follow MainDay / MainDark.

## 3. Get started
Reuse the existing auth logic in `src/auth/*` and the pages' API calls. Only the UI changes, except where noted.

**Sign up** (WebSignup)
- Apple and Google first, then email.
- First and last name side by side, with the hint "Exactly as it appears on your driver's licence".
- Email, and a password with one live check: "At least 8 characters".
- The required terms checkbox, with links to `/terms-conditions?section=terms-of-service` and `?section=privacy`. **Continue** stays disabled until it's ticked.
- Acceptance is saved the same way the app saves it (`termsAcceptedAt`). If the web signup endpoint doesn't send it yet, add it under Backend changes in BUILD-NOTES. Don't invent a new field.

**Log in** (WebLogin)
- Apple, Google, email and password. "Forgot password?" link.
- No Remember me; let the browser's password autofill handle it.

**New Apple/Google user · agree to terms** (WebAuthStates, panel 1)
- A `Dialog` with the account row, "One last thing", the checkbox, **Agree and continue** (disabled until ticked) and Cancel (logs out).

**Finishing sign-up after a restart** (same rules as the app's 01 SPEC). When someone is signed in:
- `termsAcceptedAt` is empty → show the terms dialog first.
- else `onboardingCompletedAt` is empty → go to Verify phone, with a "Log out" link and no back button.
- else → the page they were going to.

**Verify phone** (WebPhoneVerify): number, then the 6-digit code with a resend timer and "Change number". The wrong-code and verified states are on the Account states board.

**Confirm email** (WebAuthStates panel 6), **Forgot → link sent** (panel 3), **Set new password** (panel 4), **Reset link expired** (Account states board).

**Guest · create an account to book** (WebAuthStates panel 2): a `Dialog` when a signed-out person tries to book, favourite or message. After sign-up, return them to the same listing (keep the existing `withAuthBackground` behaviour).

**First booking · licence check** (WebVerify): Didit. "Finish on this computer or your phone", and the booking stays saved. Keep the existing `DiditCallbackPage`.

## 4. Live bugs fixed in W1 (PARITY.md section 6)
- Sign-up sends `acceptedTerms: true` (the checkbox above) for email, Apple and Google. Report what happened to web sign-ups that skipped it.
- Invite codes: the web accepts `/i/<code>` (the app's link format) as well as `/invite?code=`. After any sign-up it calls `applyReferralCode` with `ryr_referral_code`, then clears it. The invite landing board (WebInviteLanding) is W6. Until then, keep today's referral landing page working.
- Canonical origin **https://rentyourride.ca**:
  - `PageMeta.tsx`, `publicWebOrigin()` and `PUBLIC_WEB_ORIGIN` in `deploy-prod-ec2.sh` point at it, and the bedev host in `payouts.service.ts` uses it.
  - Add a `/list-your-ride` → `/profile/list-your-ride` redirect.
  - These API and deploy-script changes ship with the redesign launch, so list them in BUILD-NOTES under "Ship at cutover".
- GA4 funnel events: `sign_up` and `login` (method: apple / google / email).

## 5. System states
404, offline, something went wrong, session expired: `StateScreen` with the board illustrations and copy.

## Done when
- [ ] `/dev/ui` shows every component in light and dark.
- [ ] The homepage, every W1 page and every W1 state match the boards at 1440 and 390 wide, light and dark.
- [ ] Keyboard focus is visible, and every icon button has an `aria-label`. Text contrast is 4.5:1 or better. Reduced motion is respected.
- [ ] Sign up, log in, Apple, Google, forgot/reset, verify phone and email work on fedev against bedev.
- [ ] `npm run web:typecheck` passes.
- [ ] The live bugs in section 4 are fixed on fedev.
- [ ] Deployed to **fedev** from `web-redesign`.
- [ ] `W1-get-started/BUILD-NOTES.md` lists anything that differs from the boards, any backend change needed, and screenshots (1440 and 390, light and dark) in `W1-get-started/build-png/`.
