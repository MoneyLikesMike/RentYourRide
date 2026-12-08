# Marketing pages: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Screenshots: `build-png/`, taken on fedev against bedev. Desktop ~1440, phone 390 where noted.

## What was built

- **How it works** (`/how-it-works`): guest/host steps, peace-of-mind band → `/insurance`, reveal-on-scroll (respects Reduce Motion).
- **Host your ride** (`/host`, new): hero, earnings calculator `#earnings` (`days × suggestedDaily × 0.75`, stepper 1–30, cities + vehicle types via `GET /v1/listings/smart-price/suggest`; **$59 fallback** when the suggest call fails or returns nothing), protected-on-every-trip copy (guest signs at check-in; host agrees on accept / instant book), CTA → `/list-your-ride`.
- **Protection and insurance** (`/insurance`): MB/SK Udrive cards, on-every-trip, damage steps + 911 / 204-977-7677, FAQ scrubbed of old refund/payout myths.
- **About / Learn / Contact / Download / News**: board structure; Contact uses **RentYourRide Ltd.**; Download is **App Store only** (no Android yet); News list + `/news/:slug` articles; Dec 2026 board items, no 24/7.
- **Help centre** (`/help`, topic, article, accident, message): articles from `GET /v1/articles?category=help`; search; Message us → `POST /v1/support/cases` (+ photo upload); `/faq` → `/help`.
- **Invite landing** (`/i/:code`, `/r/:code`, `/invite`): MB/SK copy; W1 credit-through-signup path unchanged.
- **Terms and policies**: new sections `fees`, `rental-agreement`, `community`; aliases (`drivers-acknowledgment` → `rental-agreement`, etc.). **Rental agreement terms** are word-for-word from `constants/guestRentalAcknowledgmentTerms.js` + `RENTAL_TERMS_VERSION` (`2026-11-30`), shown on the page. Policy CONTENT.md updates 1–17 applied in content files.
- **PayPal**: removed from reachable add-card / payment-method UI (`AddPaymentMethodModal` card-only). Checkout has no PayPal path. Off-platform policy still names PayPal as a prohibited example.
- **SEO / cutover prep**: `scripts/prerender-marketing-meta.mjs` writes `dist/<route>/index.html` shells (title, description, canonical, OG/Twitter); wired in `deploy-web.sh`. Production sitemap + robots (disallow profile/messages/dev/studio/checkout/auth). Fedev robots Disallow all. `apps/web/public/wix-redirects.map` starter 301 table (copy into nginx at cutover).

Header “Host your ride” and footer “List your ride” / “Earnings and smart pricing” → `/host` and `/host#earnings`.

## Backend changes

- **MK.1:** public `GET /v1/referrals/invite/:code` → `{ valid, firstName }` for the invite landing (deployed to bedev with this pass). Smart-price suggest, help articles and support cases were already on bedev.

## Ship at cutover

1. **Deploy API before web:** ship `GET /v1/referrals/invite/:code` (public; `{ valid, firstName }` or 404) so the invite landing can validate codes and show the inviter’s first name. Already on bedev from MK.1; must be on production API before the production web cutover.
2. Point production DNS / nginx at this web build; apply `wix-redirects.map` (and Michael’s full Wix URL export).
3. **nginx `try_files`:** apply the same fedev change on production: `try_files $uri $uri/index.html $uri/ /index.html;` so pretty marketing URLs serve prerendered meta without JS.
4. Confirm production sitemap + robots go live with the production deploy (fedev keeps Disallow all).
5. **Facebook row in Account settings** — remove or replace when W6 account work lands (left in place this pass).
6. Android / Google Play badge on `/download` when the store listing exists.
7. Email/SMS/push deep links and any remaining Pinpoint URL vars (see W4 notes) as needed for www cutover.

## MK.1 (Claude live QA follow-up)

Shipped **December 7, 2026** on fedev.

1. **Terms / policies** — rebuilt on PageShell (new header/footer); board side list + phone section picker; removed duplicate “Terms & Conditions” (alias `?section=terms-conditions` → Terms of Service). Policy **Last updated: December 7, 2026**.
2. **News** — filters out `category=help` (and non-news). Board card layout. Dates used (confirm before inventing day numbers):

   | Item | Display date | Sort key |
   |---|---|---|
   | A brand new Rent Your Ride website | December 2026 | 2026-12-01 |
   | Rent Your Ride for iPhone | December 2026 | 2026-12-01 |
   | Give $25, get $25 | December 2026 | 2026-12-01 |
   | Payouts the day after each trip | December 2026 | 2026-12-01 |
   | Smart pricing for hosts | October 20, 2026 | 2026-10-20 |

3. **Help articles** — `ArticleBody` now renders GFM tables, `**bold**`, and `[links](url)`.
4. **Earnings calculator** — calls `GET /v1/listings/smart-price/suggest?city=&vehicleType=&price=59` (**no year**; year±3 was wiping comps and pinning $40). Uses live `suggestedDaily` when present; **$59 fallback** only if the call fails. Winnipeg SUV currently returns comps (~$67 → ~$603 at 12 days); other city/type combos often stay on host-basis $59 until more comps exist. Copy uses “an SUV” / “a Sedan” / etc.
5. **Message us** — trip picker loads guest **and** host bookings via `fetchAllBookings()`.
6. **Icons** — Warning/Phone/Truck icons replace ⚠️📞🚗; accident step says “Report it in your trip”.
7. **Help topic cards** — board one-liners instead of “Browse articles”.
8. **Insurance FAQ** — pulls help articles matching insurance / damage / after-trip; cancellation rule stated plainly.
9. **Invite landing** — validates via `GET /v1/referrals/invite/:code`; invalid → “This invite link isn’t valid” (sign-up still offered); valid → “[First name] gave you $25” when known.
10. **Get the app** — App Store badge under the QR.
11. **nginx (fedev)** — `try_files` includes `$uri/index.html` so `/host`, `/about`, `/help/article/…` serve prerender shells (confirmed with curl). Same change listed under Ship at cutover for production.

## MK.2 (Claude live recheck leftovers)

Shipped **December 7, 2026** on fedev.

1. **Message us trip picker** — current/upcoming + ended in last 60 days, newest first, max 6 as `car · dates · Guest/Host`; **Another trip** opens a searchable list of the rest (deduped by booking id).
2. **Get the app** — App Store badge uses `/home/appleStore.png` with fixed size under the QR (visible in light/dark); feature cards are a 2×2 grid beside the QR on desktop.
3. **News** — Give $25 / get $25 card uses `/home/everyday-rides.png`.
4. **Earnings copy** — “an SUV”, “a sedan”, “a truck”, “a van”.
5. **Invalid invite tab title** — `Invite link not valid | Rent Your Ride`.

## Still needed from Michael

1. **Full Wix URL export** (page + blog paths) to finish `wix-redirects.map` before cutover.
2. Android store URL when available.
3. Confirm Static Maps / any remaining share-preview assets if production OG image needs a new brand 1200×630 (default `og-home.jpg` today).

## Decisions / gaps

- Smart-price calculator uses the live suggest endpoint (see MK.1); otherwise **$59** fallback. Fine print states which.
- Terms/policies use PageShell as of MK.1.
- Additional drivers / Schedule A removed from user-facing policy and the old agreement clauses; rental agreement section is the seven guest acknowledgment terms + version date.
- Social “Facebook” share/footer links stay (company page / share targets), distinct from Account Facebook login.
- `npm run typecheck` passes in the worktree.

## Screenshots

| File | What |
|---|---|
| `build-png/01-how-it-works.png` | How it works hero + steps |
| `build-png/02-host-earnings.png` | Host landing + earnings calculator |
| `build-png/03-insurance.png` | Protection and insurance |
| `build-png/04-help-home.png` | Help centre home |
| `build-png/05-terms-rental-agreement.png` | Rental agreement terms + version |
| `build-png/06-download.png` | Get the app (App Store only) |
