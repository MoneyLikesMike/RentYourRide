# Marketing pages (website, Stage 1)

Branch `web-redesign`, fedev only, same rules as W1–W4. This is the last Stage 1 section before rentyourride.ca moves off Wix.

**Sources:**
- **Copy:** `../CONTENT.md`. It covers every page, the 17 policy updates and the extra fixes. The app's rules win over the old site's wording.
- **Help articles:** the app's help studio (`05-account/HELP-ARTICLES.md`), served by `GET /v1/articles?category=help` and `GET /v1/articles/:slug`. The website reads the same articles. Don't hard-code FAQs.
- **SEO:** `../PARITY.md` section H (marketing pages) and "SEO and pre-rendering".
- **Boards** (`reference-html/`):
  - WebHowItWorks
  - WebHostLanding
  - WebInsurance
  - WebAbout
  - WebLearn
  - WebHelp and WebHelpStates (Help centre)
  - WebPolicies and WebPolicyFees
  - WebNews
  - WebContact
  - WebDownload
  - WebInviteLanding
  - WebErrorStates (404)
- **Phones (< 768):** single column, same content. Use the app PNGs where a page exists in the app (Help: `05-account/reference-png/04a–04g`).

Use the W1–W4 components and page template (glass header, footer, Carter One titles, capsule buttons, cards). Hero titles use the highlighter underline from the boards. Every page works in light and dark.

## 0. Routes

| Page | URL | Notes |
|---|---|---|
| How it works | `/how-it-works` | |
| Host your ride (landing) | `/host` **(new)** | Header "Host your ride" and footer "List your ride" point here. Its **List your ride** buttons go to `/list-your-ride` (the wizard, rebuilt in W5). Footer "Earnings and smart pricing" → `/host#earnings`. |
| Protection and insurance | `/insurance` | |
| About | `/about` | |
| Learn | `/learn` | |
| Help centre | `/help`, `/help/topic/:topic`, `/help/article/:slug`, `/help/accident`, `/help/message` | `/faq` redirects to `/help`. |
| Terms and policies | `/terms-conditions?section=…` | Keep every existing `section` value; the app links to them. Add `fees`, `rental-agreement`, `host-rules`, `community`. |
| News | `/news`, `/news/:slug` | |
| Contact | `/contact` | |
| Get the app | `/download` | |
| Invite landing | `/i/:code` (also `/r/:code`, `/invite?ref=`) | |
| 404 | `*` | |

Keep any other existing marketing path working. If one is renamed, add a redirect in the router and list it in BUILD-NOTES.

## 1. How it works (WebHowItWorks)
- **Hero:** "From search to the open road", and the intro line.
- **Two columns of 4 steps** (For guests / For hosts), with the copy from the board. Each has its CTA: Find a ride / List your ride.
- **"Peace of mind" band:** licence verification (Didit), photos at both ends (10 at check-in, 8 at return), the signed agreement, and Udrive coverage. It links to `/insurance`.
- **Copy rules (CONTENT.md):**
  - 10% trip fee, and hosts keep 75%.
  - Free cancellation more than 24 h before pickup.
  - Hosts have 8 hours to reply.
  - Check-in "on your phone, in the app or the browser".
  - Payouts the day after the trip ends.
  - Listing takes about 15 minutes.
- Steps rise in as they scroll into view, using the homepage's `.rv` reveal. Under reduced motion they appear without animation.

## 2. Host your ride (WebHostLanding)
- **Hero:** "Let your ride work for you", the three proof chips, List your ride / How hosting works.
- **Earnings calculator** (`#earnings`). It uses the same maths as the app's list-your-ride landing (04-hosting SPEC section 5):
  - amount = days booked × suggested daily price × 0.75;
  - days booked: a stepper, 1–30, default 12;
  - the suggested price comes from the smart-price endpoint the app uses, for the chosen city (Winnipeg, Brandon, Regina, Saskatoon, …) and vehicle type. If that endpoint needs sign-in or isn't reachable, use $59, the app's fallback. Say which in BUILD-NOTES.
  - The amount chip animates when it changes.
  - Fine print: "after the 25% Rent Your Ride fee. Extras and delivery are paid to you in full on top."
- **3 steps** and the **Protected on every trip** card.
- **Fix the board's copy:** "Both of you sign at check-in" is wrong. Write: "The guest signs the rental agreement at check-in. You agree to it when you accept the request (or by turning on instant book)."
- **CTA band:** List your ride.

## 3. Protection and insurance (WebInsurance)
- **Manitoba and Saskatchewan Udrive cards:** $50,000 vehicle value (can be increased), $200,000 liability, deductible $500 (MB) / $700 (SK), paid by the guest if there's damage.
- **"On every trip":** verified drivers, photos at both ends, the signed agreement, help with disputes (ask within 48 hours of a charge).
- **"If there's damage":** the steps from the board, with the 911 and 204-977-7677 lines, and a link to `/help/accident`.
- **FAQ:** pull the matching help articles (insurance, damage, after-trip charges) from the articles API.
- **Live bugs (PARITY H):** remove the old 50% cancellation answer, "up to five business days" and "host cancels free after 24 h". Link to the cancellation policy instead.
- Minimum age 18; hosts can set a higher age.

## 4. About (WebAbout)
The board's copy. Mission, the three cards (a diverse selection, a trusted community, local to the Prairies: "Built in Winnipeg, serving Manitoba and Saskatchewan"), and the contact / news CTA.
- Replace "vehicle owners" and "hail a driver" with "hosts" and the board's wording.

## 5. Learn (WebLearn)
- **Hero**, then three cards: Guides → `/how-it-works`, FAQ → `#faq`, Insurance → `/insurance`.
- **Guides for guests** and **Guides for hosts:** each item links to its help article (`/help/article/:slug`).
- **FAQ:** the 8 questions on the board, answered from the help articles where one exists, otherwise in CONTENT.md wording. Then "Visit the Help centre".
- **Live bugs:** "8 steps" (not 5), no "24/7".

## 6. Help centre (WebHelp, WebHelpStates; app 04a–04g)
- **Home (`/help`):**
  - Search, from the articles API, debounced.
  - **On a trip now:** shown only when signed in with an active trip (from the W3 trips data). It links to the "This trip" page.
  - Accident or breakdown → `/help/accident`.
  - Six topic cards: Booking and paying, Trips and check-in, Hosting, Payouts, Account and licence, Damage and charges.
  - Popular articles (`popular` flag).
  - Still need help: Message us, email, and the phone line for trips happening now.
- **Topic (`/help/topic/:topic`):** article list for the topic.
- **Article (`/help/article/:slug`):**
  - Render the article body as the app does: bold, lists and links.
  - Related articles.
  - "Was this helpful?" only if the app has it.
- **This trip:** the common-problem rows from WebHelpStates.
  - Message your host: the W4 conversation.
  - I need the car longer: the W3 extend dialog.
  - I'm going to be late: the late-return article.
  - Plus a call button.
- **Accident or breakdown (`/help/accident`):** the 4 steps, Call 911, Call Rent Your Ride, and Report damage (the W3 report flow when signed in on a trip).
- **Message us (`/help/message`, app 04f/04g):**
  - Topic chips, an optional trip picker (the person's trips), the message, and up to 3 photos.
  - Sends `POST /v1/support/cases`, with photos uploaded through `POST /v1/support/photos` first, exactly as the app does.
  - Then "Message sent" with the case number. "We reply by email, usually within a few hours."
  - Signed out → log in, then come back to the form.
- `/faq` → `/help` (301-style redirect in the router).

## 7. Terms and policies (WebPolicies, WebPolicyFees)
- **One page with a side list** (on phones it becomes a section picker):
  - Terms of Service
  - Privacy Policy
  - Cancellation policy
  - Fees and charges **(new)**
  - Rental agreement terms
  - Late returns and extensions
  - Cleaning, smoking and pets
  - Tickets, tolls and towing
  - Damage
  - Booking times
  - Payments outside the app
  - Community guidelines
  - Host rules
- `?section=` selects one, and the old values keep working (map any renamed ones). Each section has its own "Last updated".
- **Apply every policy update in CONTENT.md (1–17) and the extra fixes** to the content files. This is where the "old copy" live bugs get fixed:
  - Late returns: 30-minute grace, then half a day or a full day, plus the trip fee, $20 and the processing fee.
  - Cleaning, smoking and pets: a flat $150 + $10 each.
  - Fuel, kilometres, and improper return ($50).
  - Tickets: + $10, and "after-trip charges" instead of "Reimbursement tool". The guest asks for help within 48 hours.
  - Processing fee: 10% of after-trip charges, minimum $1.
  - Fees: 10% trip fee (refunded on cancellation); the host fee is 25%.
  - Payouts: the day after the trip ends (weekly on Mondays as an option).
  - Taxes: the CRA summary, and SIN or business number in Payout settings.
  - Booking times: the new notice options, 8-hour reply, turnover.
  - Cancellation: add the extension hold line, and the host-cancel consequences.
  - Travel credit and invites.
  - Reviews: shared when both have reviewed, or after 14 days.
  - Didit for licence checks.
  - Privacy: Didit, Stripe, CRA reporting; camera and location only when needed.
  - Legal name **RentYourRide Ltd.** everywhere (the Privacy Policy still says "Mobi Ride Share Ltd.").
  - Remove security deposits, PayPal, Facebook, "Additional Driver" and "Schedule A".
  - Guest / host wording everywhere.
  - Fix the "Drivers Acknowledgment" placeholder: it becomes "Rental agreement terms", with the 7 terms from the app.
- **Fees and charges:** the board's tables.
  - When you book: trip fee, host fee, extras, delivery, longer-trip discount.
  - After the trip: each charge and its amount, the inconvenience fees, and the processing fee.
  - Cancellation: link to the cancellation section.
  - Travel credit rules.
- All "Last updated" dates become the day this ships.

## 8. News (WebNews)
- **List:** category chips (All, Company updates, Platform updates, Partnerships, Press releases) and the cards.
- **Add these items** (board copy): the new website (Dec 2026), Rent Your Ride for iPhone, smart pricing, give $25 / get $25, and payouts the day after each trip.
- **Article page (`/news/:slug`):** title, date, category, body and the share link. The existing articles keep their slugs.
- Remove "24/7" from `newsUpdates.ts`.

## 9. Contact (WebContact)
- Help centre card (with search), **Message us** (→ `/help/message`), "On a trip right now?" with 204-977-7677, and email support@rentyourride.ca.
- **Company line:** "RentYourRide Ltd. · Winnipeg, Manitoba, Canada". The board's "Rent Your Ride Inc." is wrong.
- Keep Crisp on this page, with "we reply as soon as we can". No "24/7".

## 10. Get the app (WebDownload)
- **QR code** to a smart link that opens the App Store on iPhone and Google Play on Android. Use the existing store URLs; if there's no Android app yet, show App Store only and say so in BUILD-NOTES.
- The four feature cards from the board, and "Everything works on the website too."

## 11. Invite landing `/i/:code` (WebInviteLanding)
- "[Inviter first name] gave you $25" (from the invite lookup the app uses; just "You've got $25" if the code has no name), "$25 off your first trip".
- **Fix the board's copy:** "Rent a car from people in Winnipeg" becomes "Rent a car from people across Manitoba and Saskatchewan".
- Sign up with Apple / Google / email, carrying the code through sign-up so the credit is applied. This was fixed in W1; confirm it end to end here. "Already have an account? Welcome credit is for new accounts." with Log in.
- Example-trip card ($120 − $25 = $95, "Plus the trip fee. Credit covers the trip price.") and the three steps.
- Signed in already: "Welcome credit is for new accounts", with Find a ride.

## 12. 404 (WebErrorStates)
"This road doesn't go anywhere", with Back to home and Find a ride, and the road illustration. Return a real 404 status from nginx for unknown paths where possible (see 13). If not, `noindex` it.

## 13. SEO, sharing and cutover prep
- **Static HTML for marketing routes:** use PARITY's "lightest option". Extend `scripts/deploy-web.sh` / the pre-render step to write `dist/<route>/index.html` with the right `<title>`, description, canonical (`https://rentyourride.ca/...`), Open Graph and Twitter tags, and JSON-LD (Organization on About, FAQPage on Help topics if easy). Cover:
  - every page in this SPEC;
  - each `/news/:slug`;
  - each `/help/article/:slug`.
  
  The SPA still boots on top.
- **Default OG image:** a 1200×630 brand image for pages without their own.
- **sitemap.xml:** every marketing route, plus news, help articles and listings. **robots.txt:** allow everything except `/profile`, `/messages`, `/dev`, `/studio` and the checkout and result routes.
- **Old Wix URLs:** build the 301 mechanism now (an nginx map or router table, whichever fits the deploy). Fill it with the paths you can infer (e.g. `/blog/*` → `/news/*`, `/faq` → `/help`). Leave a clearly marked list for Michael's Wix URL export. List it under "Still needed from Michael".
- **Canonical host:** every canonical and OG URL uses `publicWebOrigin` (rentyourride.ca in production, fedev on fedev).

## 14. Analytics

GA4, no personal data:
- `page_view` (automatic);
- `cta_click` (page, cta: find_ride / list_ride / download / contact);
- `earnings_calculator_change` (days, city, type);
- `help_search` (query length, result count — never the text);
- `help_article_view` (slug);
- `support_case_sent` (topic);
- `invite_landing_view`;
- `invite_signup_start` (method).

## Done when
- [ ] Every page matches its board at 1440, and works at 390, in light and dark.
- [ ] All CONTENT.md policy updates and extra fixes are in the content files. A search of `apps/web/src` finds no:
  - "24/7" (except the review quote);
  - "Mobi Ride Share";
  - "security deposit";
  - "PayPal" or "Facebook";
  - "Additional Driver" or "Schedule A";
  - "Rent Your Ride Inc.";
  - "renter" or "owner" in user-facing copy;
  - "five business days";
  - "50%" refund copy.
- [ ] The Help centre reads the live articles API. Search, topics, article, accident and Message us work. A support case is created on bedev and shows a case number.
- [ ] `/terms-conditions?section=` works for every old value and the new ones.
- [ ] The invite landing applies the credit at sign-up (test a new bedev account through `/i/:code`).
- [ ] The earnings calculator matches the app's numbers for the same city, type and days.
- [ ] View-source on fedev for each marketing route shows the right title, description, canonical and OG tags without JavaScript.
- [ ] sitemap.xml and robots.txt are served. Unknown URLs show the 404 page.
- [ ] Keyboard and screen-reader basics: the policy side list is a nav, accordions are buttons, the calculator stepper has labels.
- [ ] `npm run web:typecheck` passes.
- [ ] `Marketing-pages/BUILD-NOTES.md` (in the main checkout) has screenshots in `build-png/`, "Backend changes" (if any), "Ship at cutover" and "Still needed from Michael" (Wix URLs, store links if missing).
