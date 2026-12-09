# 07 · Admin dashboard: prompts

## Prompt A1 (shell, Overview, Trips, Members)

Read design/redesign/07-admin/SPEC.md and the boards in 07-admin/reference-html (PNG previews in board-png). Michael chose to rebuild the admin in apps/admin and retire the legacy Admin-old app.

**Before any deploy:** save the current legacy admindev build (the static files at admindev.rentyourride.ca) as a tarball in S3, `admin-legacy-rollback-<date>.tgz`, because `scripts/deploy-admin-legacy-prod.sh` copies from admindev. Confirm where it is.

**API (bedev first; production only on Michael's OK):**
- B1 overview
- B2 bookings list with all statuses, including declined and no-show
- B3 booking full detail, plus read-only conversation messages
- B9 users filters, credits and devices
- B10 resolved photo URLs with real times. No `new Date()` fallback in `mapLifecyclePhotos`.
- B11 admin audit log, with every existing admin write recorded

All `@Roles('admin')`. Never return password, OTP or token fields, bank details or SIN. Add tests for the overview totals and the photo mapping.

**Admin app (apps/admin):**
- Shell per SPEC §1: dark side menu, top search, environment chip, light-teal page, RYR tokens.
- Overview per §2.
- Trips list and detail per §3.
- Members list and profile per §4, reusing the existing notes, block/unblock, verify-email, PATCH and DELETE endpoints, with confirm dialogs.
- Dates as "Dec 7, 2026 · 6:00 PM" in Winnipeg time. Money as $2,952.40.
- Hide the nav items for sections that aren't built yet.

**Deploy:** deploy the admin app to admindev.rentyourride.ca (bedev) and tell Claude. Add BUILD-NOTES.md in 07-admin. Commit on a branch `admin-rebuild`. Don't touch Michael's uncommitted WIP, and never stash it.

Also tell Michael:
- Who or what created the production test accounts on Dec 8 10:00 AM (`w5.payout.409…@example.com`, "Temp Fourohnine"), and make sure tests can't create accounts on production again. Don't delete them without his OK.
- Assisted bookings (`feat/assisted-finish-booking`) isn't in production, so keep its nav hidden until he decides.


## Note for A2/A3 (Dec 8): Crisp, Didit and Stripe connections

Michael added the Crisp, Didit and Stripe connections (SPEC §11, B12–B14, board AdminLicences, and Crisp/Stripe parts on AdminSupport, AdminMember and AdminPayouts). Build them in A2 (Didit, Stripe) and A3 (Crisp). Michael creates the Crisp API token and adds `CRISP_TOKEN_ID` / `CRISP_TOKEN_KEY` himself. Ask him when A3 starts.
