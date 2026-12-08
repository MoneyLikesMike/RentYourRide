# W6 Account: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Screenshots: `build-png/`, taken on fedev against bedev as `qa-w2-ready-1206@` (Wready). Desktop ~1440 light.

## What was built

Account pages use the redesign shell (header, account side list, phone tab bar). On phones the side list is hidden and those links are rows on the profile hub. The header bell polls unread count about every 60 seconds and when the tab is focused. On desktop it opens the latest six, with Mark all read and See all. On a phone it opens `/notifications`. Log out asks first.

| Page | URL |
|---|---|
| Profile hub | `/profile` |
| Personal info | `/profile/personal-info` |
| Own public profile | `/profile/public` |
| Someone else’s profile | `/u/:userId` (noindex) |
| Login and security | `/profile/security` |
| Payments | `/profile/payments` |
| Travel credit | `/profile/credit` |
| Invite friends | `/profile/invite` |
| Favourites | `/profile/favourites` |
| Notification settings | `/profile/notifications` |
| Notifications inbox | `/notifications` |

### Old → new redirects

| Old | New |
|---|---|
| `/profile/overview` | `/profile` |
| `/profile/edit` | `/profile/personal-info` |
| `/profile/account-settings`, `/profile/contact-information` | `/profile/security` |
| `/profile/payment-information` | `/profile/payments` |
| `/profile/referrals-credits`, `/profile/referrals-&-credits` | `/profile/invite` |
| `/profile/favorites` | `/profile/favourites` |

### Behaviour kept from the app

- Licence CTA on the hub; verified ticks; activity counts.
- Photo change + **Remove** (`DELETE /v1/users/me/avatar`); name lock when licence verified; about 500; address Places dialog; licence fields read-only.
- Public profile from `GET /v1/users/:id/public-profile` — real reviews and live rides; own footnote.
- Email change (link lands on the website, not the iOS scheme); phone change with Call me when `voiceAvailable`; password change/add; Apple/Google connect; delete eligibility; no Sessions; no Facebook; no raw licence number field.
- Cards: default, edit billing, remove with move-card (`PATCH /v1/bookings/:id/payment-method`); receipts → `/profile/trips?tab=past`; no PayPal; friendly errors.
- Travel credit ledger from `GET /v1/referrals`; “use credit at checkout” toggle in `localStorage` (`ryr_use_travel_credit`) for the W2 checkout default; no “deposits” copy.
- Invite link via `publicWebOrigin` (`www`); share; real invites list; Remind = share; credit-earned celebration once.
- Favourites grid + empty; notification topics + news consent; inbox deep links via `tripLinks.ts`.

### `/profile/` nginx fix

Static assets live under `public/profile/*.png`. Without an index shell, nginx treated `/profile/` as a directory and returned **403** (same class of bug as `/find-your-car/`). Deploy now copies `dist/index.html` → `dist/profile/index.html`.

## Invite at sign-up (pre-check)

Live `web-redesign` code already stores the invite code from `/i/:code` (and `?ref=`) in `sessionStorage`, then calls `POST /v1/referrals/apply-code` after email register and after Apple/Google when `isNewUser`. **Not a live bug** — no hotfix needed for apply-code.

## Backend changes

### Additive (deployed to **bedev** with this pass; production only on your OK)

`GET /v1/users/:id/public-profile` (no auth)

Returns only public fields: `id`, `firstName`, `city`, `joinedYear`, `about`, `avatarUrl`, `verified.{email,phone,licence}`, `tripCount`, `reviewCount`, `rating`, `listings[]`, `reviews[]`. Unknown or deleted user → **404**. Unit tests assert the DTO has no private keys (`public-profile.dto.spec.ts`).

### Already on bedev (web client filled)

`DELETE /v1/users/me/avatar`, `POST /v1/users/me/password`, `POST /v1/users/me/link/apple|google`, in-app notifications list / unread-count / read / read-all, notification-settings topic keys.

## Email / deep links

| Email / event | Lands on |
|---|---|
| Password reset | `/reset-password?token=…` |
| Verify email | `/verify-email?token=…` |
| Confirm email change | `/confirm-email-change?token=…` (website “Email updated”, not iOS scheme) |
| List your ride | `/profile/list-your-ride` (via `publicWebOrigin`) |
| Card / payment notifications | `/profile/payments` (was payment-information) |
| Credit earned | `/profile/credit` |
| Trip / booking pushes | same `tripLinks` mapping as W3 |

## W6.1 (Claude live walk)

Fedev-only polish after the first live walk:

1. **`/u/:id` links** — Host card on listings (“Hosted by …”), guest card on host trips, W4 thread header (name + avatar), and reviewer names when we have an id. Public listings now include `hostUserId`; guest reviews include `guestUserId`; public-profile reviews include `reviewerUserId`.
2. **Phones** — Account sub-pages and `/notifications` show a back control to `/profile`. Crisp launcher is hidden on `/profile/*` and `/notifications` at phone widths (same pattern as messages).
3. **Delete account** — Red outline button on Login and security (confirm dialog still uses the filled danger action).
4. **Phone display** — `formatPhoneForDisplay` shows `(204) 555-0142` for North American numbers (security, notification settings, verify flows).
5. **Payments empty** — One “Add a card” in the empty state; the header button only appears when there is at least one card.
6. **`document.title`** — `PageMeta` uses `useLayoutEffect`; trip list and trip detail set titles so opening a trip from the bell does not keep “Notifications”.

## Ship at cutover (go-live order)

1. **Production API first** — Deploy the bedev Nest build that includes `GET /v1/users/:id/public-profile` **and** public listing `hostUserId` / review user ids (this branch’s API). Additive; safe ahead of the website.
2. **Then production web** — Deploy this `web-redesign` web build to www/app (only on your OK). Needs the API from step 1 live, or “Hosted by” / `/u/:id` from listings and reviewer links will 404 or stay unlinked.
3. Confirm email/SMS/push templates that still point at old account paths (`/profile/payment-information`, `/profile/referrals-credits`, `/profile/edit`, `/profile/contact-information`) are updated or rely on the redirects.
4. `/profile/` SPA shell (`dist/profile/index.html`) must ship with the web deploy so nginx does not 403 the hub.

## Decisions / gaps

- **Licence province** on personal info uses `addressProvince` (no separate licence-province field on `me`).
- **Invite Remind** only shows for statuses the API returns; bedev invite rows are `pending` / `earned`, so Remind may not appear for “invited only”.
- **News consent** patches `{ news: true/false }`; the API stamps consent time; `web_settings` source is not stored as a separate field.
- **Your rides / List your ride / Payouts** still use older page chrome; side-nav links point at the new account URLs.
- Phone screenshots at 390 and dark-mode captures were not re-shot in this pass; Claude can walk those on fedev.
- `npm run web:typecheck` passes in the worktree.

## Screenshots

| File | What |
|---|---|
| `build-png/01-hub-desktop.png` | Profile hub, side list, verified, activity, hosting |
| `build-png/02-security-desktop.png` | Login and security (email/phone/password, Apple/Google, licence, delete) |
| `build-png/03-payments-desktop.png` | Cards, travel credit row, receipts → Trips |
| `build-png/04-notifications-inbox-desktop.png` | Inbox with unread, Mark all read, settings gear |
| `build-png/05-public-profile-desktop.png` | `/u/:id` public profile (noindex), own footnote |

## Fedev

- Web: https://fedev.rentyourride.ca → bedev API
- Public profile smoke: `GET https://bedev.rentyourride.ca/v1/users/<uuid>/public-profile` → 200 with public fields; unknown uuid → 404
- Example walk: log in as `qa-w2-ready-1206@rentyourride.ca` (password from W2 BUILD-NOTES), open `/profile`, `/profile/security`, `/profile/payments`, `/notifications`, `/u/<self-id>`
