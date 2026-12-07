# Website prompts for Cursor

## Prompt W0 — review only (no code changes)

Read `design/redesign/06-website/PLAN.md` (including "Design boards"), `design/redesign/FOR-CLAUDE.md` and the app SPECs in `design/redesign/01-…05-…`. Then audit `apps/web` against the app and write `design/redesign/06-website/PARITY.md`. Change no code.

1. **Feature parity table.** One row per app feature, grouped by the plan's sections (W1–W6 + marketing). Columns:
   - app screen file(s);
   - web route + page/component, if any;
   - status: **missing**, **old design, works**, **old design, partly works** (say what's missing), or **broken**;
   - API endpoints the app calls for it, and whether the web calls the same ones;
   - notes.
   Include the newer app features: host calendar (PUT /blocked-days), smart pricing, extensions, after-trip charges, cancellation with refund preview, reviews, auto messages and saved replies, chat attachments / read receipts / search / mute / archive / report / block, help centre, notifications inbox + settings, payouts (Stripe Custom: dashboard, detail, settings, tax, bank change, returned payout), travel credit at checkout, invites, saved requests while the licence is reviewed, check-in / return photos and agreement signing.
2. **Website-specific questions** from the plan: Apple / Google sign-in on the web, how the session is kept and what moves with the domain change, camera capture for check-in / return in phone browsers (what the app's check-in endpoints expect: photo count, order, metadata), live chat updates, Didit on the web, Stripe on the web (Payment Element vs card element; travel credit), analytics, and SEO (what would it take to pre-render marketing and listing pages with the current Vite setup).
3. **Shared code.** What in `apps/web` can stay (API client, auth, Stripe, maps, Places) and what should be rebuilt with the new tokens. Is there a shared design-token or component layer yet? Propose the smallest set of web UI components to build first (mirroring the app's `components/ui`: Button, TextField, IconButton, header, TitleBlock, BottomActions, ResultScreen, Sheet → Dialog/Drawer, tab bar), with names and props.
4. **Cutover readiness.** Read `apps/web/WEB_DEPLOY.md` and the infra code: what's already set up for rentyourride.ca / .com (ALB rules, ACM, CORS, auth return URLs, email link domains), and what's left. List anything that only Michael can do (DNS at the registrar, Wix, Apple / Google consoles, Stripe, Didit dashboards).
5. **Content.** Read `CONTENT.md`. For each policy update listed there, confirm which file and section in `apps/web/src/content` it touches, and list anything in the old copy that contradicts the app and isn't covered yet. Don't edit the copy yet.
6. **Risks and decisions.** Anything that blocks the plan, or that Michael needs to decide.

Report back in chat with a short summary and the path to PARITY.md.

## Prompt W1 — foundation, homepage and get started (send after W0's report is reviewed)

Read `design/redesign/06-website/W1-get-started/SPEC.md`, `../PLAN.md`, `../CONTENT.md`, `../PARITY.md` and `design/redesign/theme.js`. Then:
1. Create the branch `web-redesign` from `main`, and work only there.
2. Build the foundation first (tokens, fonts, motion, the `src/components/ui/` set, the `/dev/ui` page). Deploy to fedev (`npm run web:deploy:testing`) and stop. Report back so Michael and Claude can review `/dev/ui`.
3. After the OK, build the homepage and the get-started pages and states, matching the boards in `W1-get-started/reference-html/` at 1440 and 390 wide, in light and dark. Deploy to fedev again.
4. Write `W1-get-started/BUILD-NOTES.md` with screenshots in `build-png/`.

Never deploy this branch to production. Don't change the API unless BUILD-NOTES explains why.

## Prompt M1 — NOT USED (Michael, Dec 6: fold these fixes into the redesign sections; see PLAN.md "Live bugs folded in")

From `PARITY.md` section 6, "Breaks things people use today". Work on `main` in a branch `fix/web-live-issues`, deploy to **fedev** first, report back, and deploy to production only after Michael says so. Keep the current design; this is behaviour and copy only.

1. **Payout setup:** `GetPaidForm.tsx` sends `tosAccepted` (with the Stripe Connected Account Agreement checkbox, same wording as the app) and `businessType`. Test a new host finishing setup on fedev with Stripe test data.
2. **Invite codes:** call `applyReferralCode` after sign-up (email, Apple and Google) when `ryr_referral_code` is in session storage, then clear it. Make the web accept the app's link format `/i/<code>` as well as `/invite?code=`.
3. **Sign-up terms:** add the required "I agree to the Terms of Service and Privacy Policy" checkbox to sign-up (email and the Apple/Google first sign-in) and send `acceptedTerms: true`, the same way the app does. Check what happened to web sign-ups so far without it and report.
4. **Checkout result:** only show "Booking confirmed" when the booking status is confirmed. `awaiting_verification` shows "Request saved — we'll send it once your licence is approved", and a normal request shows "Request sent".
5. **Trips list:** show `awaiting_verification` bookings as "Request saved · licence check".
6. **Search:** pass the chosen dates to search so booked rides drop out. Wire the filters the API supports; hide the ones it doesn't until W2.
7. **Copy that contradicts the app** (quick text edits): Insurance and FAQ (`InsurancePage.tsx`, `helpCenter.ts`): cancellation, payouts ("the day after each trip ends"), host cancellation, check-in "on your phone, in the app or the browser". Remove "24/7" in `CheckoutPage.tsx`, `ContactPage.tsx`, `LearnPage.tsx`, `newsUpdates.ts`. Use `CONTENT.md` wording.
8. **Email links:** add a `/list-your-ride` → `/profile/list-your-ride` redirect, and replace the hard-coded `bedev.rentyourride.ca` in `payouts.service.ts` with the environment's web origin.
9. **Profile:** fix remove photo and the linked Apple / Google rows (or hide the rows if the API doesn't support linking yet, and say so).

Run `npm run web:typecheck` and the API tests. Write what changed in `design/redesign/06-website/M1-NOTES.md`.

## Prompt W1.1 — fixes after Claude's review of W1 (on `web-redesign`, fedev only)

Decisions already made (see PLAN.md, "After the W0 review"):
- Canonical domain is rentyourride.ca.
- Keep Crisp chat; remove every "24/7".
- Legal name is RentYourRide Ltd.
- No analytics consent banner; the Privacy Policy describes GA4.
- Check-in photo slots stay a client rule; the API doesn't enforce them.
- Web Apple Pay / Google Pay come later.
- The Wix URL list comes from Michael before the domain switch. It doesn't block building.

Fix:
1. **Terms dialog** (new Apple/Google user): match WebAuthStates panel 1.
   - Add the account row ("Signed in with Apple / Google" and the email).
   - Add the required checkbox; **Agree and continue** stays disabled until it's ticked.
   - The build-png shot shows the old homepage behind the dialog. Confirm the signed-in homepage uses the new design, then re-shoot the dialog over it.
2. **Log in order:** Apple and Google first, then "or", then email and password, like WebLogin and the sign-up page.
3. **Listing cards:** build the name from `year make model` with normal capitalisation, like the app's RideCard, not the raw uppercase title. Skip listings with no photo in the homepage strips.
4. **Short strips:** if a strip has fewer than 4 rides, fill the empty slots with a "See all rides" tile that links to search with that strip's sort. Hide the strip if it's empty. On phones, keep the horizontal scroll.
5. **Onboarding gate:** before anything ships, confirm existing production users won't be pushed to `/verify-phone`. Check the migration or backfill that set `onboardingCompletedAt` / `termsAcceptedAt` for existing accounts (the app's 01 SPEC required it). Report how many bedev users have it empty. Don't touch production data.
6. **Licence check entry points:** keep the checkout link. Also link `/verify-licence` from:
   - the profile's "Add your driver's licence" banner;
   - Login and security → Driver's licence → Update;
   - the host's "Verify before publish" step (W5);
   - the "Request saved" and "Licence under review" states (W2).
   
   Add the W2/W5 ones when those sections are built.
7. **Rent / List cards:** use two good real listing photos for now, and leave a TODO for Michael's marketing photos.
8. **Contrast:** leave the brand teal buttons as they are for now. Michael is deciding on that separately.

Deploy to fedev, re-shoot the changed screens in `build-png/`, and add a "W1.1" section to BUILD-NOTES.md.

## Prompt W2 — find and book (on `web-redesign`, fedev only)

Read `design/redesign/06-website/W2-find-and-book/SPEC.md`, the app's `design/redesign/02-find-and-book/SPEC.md` (sections 1b–10 and its Backend changes and Answers), `../PARITY.md` sections B and 6, and `../CONTENT.md`. Build on the W1 components.

Before building, reply with a short plan:
- which search and booking parameters the app sends that the web doesn't yet;
- any API gaps for the filters;
- how you'll test 3DS and travel credit on bedev.

Then build, deploy to fedev, and write `W2-find-and-book/BUILD-NOTES.md` with screenshots. Never deploy this branch to production.
