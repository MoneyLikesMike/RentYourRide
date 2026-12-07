# W1 Get started: build notes

Branch `web-redesign` (worktree `.worktrees/web-redesign`), commits `63d3dac`, `6b30cf5`, `286381c`.
Deployed to **fedev** (`AWS_PROFILE=dev npm run web:deploy:testing`) against bedev. Nothing deployed to production. No API changes on this branch.
Screenshots (1440 and 390, light and dark): `build-png/`. Homepage shots are from fedev; the licence-check shots are from the local build against bedev (same code).

## Built

- Foundation and `/dev/ui` (earlier report).
- Homepage: hero canvas and search bar, three strips, guest and host showcases, coverage, Rent/List cards and app band, reviews marquee, footer.
- Get started: sign up, log in (page and dialog), forgot/reset, verify phone, confirm email, terms dialog, finish sign-up, licence check.
- System states: 404, session expired, bad/expired links, offline.
- Live bugs from section 4: terms (`acceptedTerms` on register), invite codes applied after sign-up, canonical apex host, and others listed in the earlier report.

## Deviations from the boards

- Board photos are blobs not in the repo. Strips, phone and browser scenes and the Rent/List cards use real listings (mint placeholder if there are none). The Rent/List cards need two real marketing photos; swap them in when supplied.
- No Google Play badge (no Android app). App Store badge plus a generated QR (`public/home/app-store-qr.svg`).
- "Verified drivers" is "Verified guests" (wording rule).
- "Earnings calculator" has no destination yet; it opens the list flow like "List your ride".
- Host-scene names and amounts are the board's sample data.
- The header scrolls away after the hero, as on the board.
- White label on teal `#3AAFA9` is about 2.7:1. It is brand-mandated but fails 4.5:1. Suggest a darker teal for text on buttons. Teal link text uses the deeper teal to pass.
- `/i/:code` invite landing is still legacy-styled.
- Licence check is a page at `/verify-licence` (WebVerify). The licence step itself is unchanged Didit (`createDiditLicenseSession`, `/didit/callback`). The account-settings modal is untouched.
  - New: Didit return can hand back router state (`ryr.diditReturnState`), so a saved checkout survives the round trip ("your booking stays saved").
  - Entry point: checkout shows a "Finish your checks" link when the API answers `VERIFICATION_INCOMPLETE`. The boards don't say where else it should appear; confirm.
- Licence-check board shows licence, email and phone in a checklist. Phone and email rows link to the existing steps.

## Behaviour changes to know about

- Existing web users with null `onboardingCompletedAt` are now sent to `/verify-phone` until they finish.
- Web sign-ups were failing 400 without `acceptedTerms`; fixed.
- Invite codes are applied after sign-up.
- "Confirm your new email" keeps its Confirm step.
- The phone-verify intro shows only when there is no stored return target.

## Ship at cutover (not done on this branch)

- API `publicWebOrigin()` / `PUBLIC_WEB_ORIGIN` and the payouts host should point at `rentyourride.ca` (apex).
- Deploy script origin for the canonical host.
- Didit callback check (`DiditService.resolveCallbackUrl`) only accepts `rentyourride.ca`, `*.rentyourride.ca` and localhost. Add `rentyourride.com` only if the `.com` domains are served directly rather than 301-redirected. Also whitelist `https://<domain>/didit/callback` in the Didit console for every production domain.
- These ship with the cutover, not before.

## Not verified

- Apple and Google sign-in in a real browser session (code paths unchanged, buttons render).
- Invite-code apply end to end on fedev.
- Tablet: homepage on fedev at 820 and 1024, light and dark, looks right (2-column strips, stacked splits). Login at 820 fine. Not walked beyond that.
- Licence-check states "In review", "Try again" and all-done were not captured; they use the same components.

## Test account

`qa-w1-web-1206a@rentyourride.ca` on bedev (QA only).

## Still need your decision (W0)

- Old Wix URL list for redirects.
- Crisp chat: keep or not, and the "24/7" wording.
- Analytics consent.
- Whether the API enforces check-in photo slots.

## W1.1 (fixes after review)

Commits on `web-redesign`: see `git log` after `286381c`. Deployed to fedev. Still no API changes and nothing on production.
Re-shot in `build-png/`: `terms-apple-*`, `terms-google-390-dark` (replace the old `terms-dialog-*`), `login-*`, `home-*` (fedev), `contact-info-1440-light` (licence link).

1. **Terms dialog:** matches WebAuthStates panel 1: account row ("Signed in with Apple / Google" and the email), required checkbox, **Agree and continue** disabled until ticked, Cancel signs out. The provider comes from the last sign-in method stored in the browser session; if it isn't known the row says "Signed in". The old shot showed the legacy homepage because it was taken before the homepage was rebuilt; the signed-in homepage is the new design and the dialog now sits over it.
2. **Log in order:** Apple, Google, "or", then email and password.
3. **Ride names:** `utils/rideName.ts` builds "year make model" from the listing's vehicle details with normal capitalisation ("2015 Dodge Grand Caravan"; GMC, BMW and short acronyms stay upper case). With no vehicle details it tidies the title. Used on the homepage strips and the phone scene. Rides with no photo are left out of the strips.
4. **Short strips:** fewer than 4 rides: one "See all rides" tile fills the empty slots (one tile at the end of the scroll row on phones). Empty strips are hidden. "See all" and the tile open search sorted for that strip: Best value `?sort=price-asc`, New hosts `?sort=trips-asc` (new sort "New hosts first", added to the search page; also reads `?sort=` for the other existing sorts). Near you opens search unsorted.
5. **Onboarding gate: needs action before cutover.** See below.
6. **Licence check entry points:**
   - Checkout "Finish your checks" (kept).
   - Profile sidebar: "Add your driver's licence" link under the steps-left box, when the licence isn't verified.
   - Contact information → License → Verify / Try again / View status now opens `/verify-licence` (back to Contact information). **Change** for an already verified licence still uses the old modal (re-verification).
   - Not built yet because the screens don't exist on the web: "Login and security → Driver's licence → Update" (profile section), host "Verify before publish" (W5), "Request saved" and "Licence under review" (W2). Add them when those sections are built.
7. **Rent / List cards:** two real listing photos (the listings with the most photos). TODO in `HomePage.tsx` for Michael's marketing photos.
8. **Contrast:** brand teal buttons left as they are.

### Onboarding gate: finding

The web sends anyone with `termsAcceptedAt` set and `onboardingCompletedAt` empty to `/verify-phone`, and anyone with `termsAcceptedAt` empty to the terms dialog.

The API backfills existing accounts once at startup (`AuthService.onModuleInit`, patch id `2026-11-25-terms-onboarding`: sets both fields to `created_at` where `terms_accepted_at` is empty). It runs only once per database, guarded by `schema_patches`.

Bedev (read-only query, `ryr-dev-secrets`): 28 users, 18 with `onboarding_completed_at` empty (11 with terms also empty). The patch ran on 2026-11-26 00:36 UTC. **8 of those accounts were created before the patch** (dates May to Oct 2026, plus one on 2026-11-26) and still have both fields empty, so the backfill did not cover them. They look like accounts that were added to the database after the patch ran (for example re-imports with their original dates). The other 10 are newer sign-ups, mostly QA accounts, mid-flow by design.

So the guard is not enough on its own. If production gets users after the patch has run (for example the legacy user migration, `migrate-prod-users.mjs`), those users would be pushed to the terms dialog or `/verify-phone` on the web, and the app would ask the same of them.

Before this ships:
- Check production read-only (Michael, `ryr-prod`): `SELECT count(*) FROM users WHERE terms_accepted_at IS NULL AND created_at < (SELECT applied_at FROM schema_patches WHERE id = '2026-11-25-terms-onboarding');`
- If not zero, run this once just before cutover (also fixes bedev if wanted):

```sql
UPDATE users
SET terms_accepted_at = created_at,
    terms_version = COALESCE(terms_version, '2026-11-25'),
    onboarding_completed_at = created_at
WHERE terms_accepted_at IS NULL
  AND created_at < (SELECT applied_at FROM schema_patches WHERE id = '2026-11-25-terms-onboarding');
```

- If the migration script can still add users later, make it set both fields, or re-run the statement after each import.

**Production result (Dec 6, read-only, `ryr-prod`):** the backfill patch was applied on 2026-12-05 14:13 UTC. 2,461 users; accounts created before the patch with terms or onboarding empty: **0**. 5 accounts have both empty, all created after the patch (people mid sign-up), so the gate is correct for them. Nothing to run before cutover, as long as no later import adds old accounts without both fields. The query ran inside a read-only transaction on the prod backend host, so no credentials left the server.

I did not change the API, bedev data or production data.

### Not done

- Apple / Google real sign-in and invite-code flow on fedev (no credentials or live code).
- The licence entry points that depend on W2, W5 and the profile section.
