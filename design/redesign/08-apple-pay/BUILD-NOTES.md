# 08 · Apple Pay & Google Pay — build notes (P1)

Branch `apple-pay` off `main`. **bedev + fedev only.**

## Shipped on this branch

### API (`apps/api`)
- `POST /v1/payments/setup-intent` → `{ clientSecret }` with `usage: 'off_session'` and `payment_method_types: ['card']`; creates Stripe customer if missing.
- Payment methods list + `paymentMethodSnapshot` include `walletType` (`apple_pay` / `google_pay`).
- Booking create stores a server snapshot of the selected PM (wallet included).
- Admin / receipt labels: `Apple Pay · Visa •••• 4242` / `Google Pay · …` via `formatCardLabel`.
- Specs: `wallet-labels.spec.ts`, `wallet-off-session.spec.ts` (setup off_session, $1 credit hold, single capture, extension hold, after-trip-style charge, snapshot).

### Website (`apps/web`)
- `WalletExpressCheckout`: Express Checkout Element `mode: 'setup'`, `currency: 'cad'`, `setupFutureUsage: 'off_session'`, Apple Pay deferred merchant token copy, Google Pay on, dark button theme when `dark`.
- Checkout: wallets at top of Pay with (and in the change sheet), then “or pay with card”; selected row shows wallet label.
- Payments: wallet buttons + wallet rows (mark, default, remove).
- Extension request: hold copy uses wallet default; “Use Apple Pay or Google Pay” toggles ECE to switch the trip’s card.

### Domains
- Script: `scripts/register-stripe-payment-method-domains.mjs`
  - **TEST (applied):** `fedev.rentyourride.ca` → Stripe Payment Method Domain `pmd_1Ukw5J…` (test mode)
  - **LIVE (dry-run only until Michael OK):** `www.rentyourride.ca`, `app.rentyourride.ca`, `rentyourride.ca`

### App (prepare only — not shipped)
- `hooks/useApplePayCheckout.js`: `payForBooking` → SetupIntent `savePaymentMethod` (still behind `EXPO_PUBLIC_APPLE_PAY_ENABLED`).
- **stripe-react-native:** repo is on `0.45.0`. Deferred cart `PaymentType.Deferred` exists; full `deferredPaymentRequest` / MPAN request type is **not** in PlatformPay as of **0.76** (only Recurring / AutomaticReload / MultiMerchant). Recommend bumping toward latest before the next TestFlight that enables the flag; re-check the changelog for `deferredPaymentRequest`.

## Design canvas
Screens aim to match the **Apple Pay & Google Pay** boards (official wallet buttons, selected wallet label, Add Apple Pay / Google Pay next to Add card).

## Deploy (this pass)
- Commit: `af98a76` on `apple-pay`
- **API → bedev** (`AWS_PROFILE=dev npm run api:deploy:dev`) — health ok
- **Web → fedev** (`WEB_INSTANCE_ID=i-0e67f72c2e674b39f AWS_PROFILE=dev npm run web:deploy:testing`) — https://fedev.rentyourride.ca
- Note: shell had a stale `WEB_INSTANCE_ID` pointing at prod web; always override to WebASG `i-0e67f72c2e674b39f` for fedev.

## P1.6 (saved wallet PMs always off_session)
- `createBookingPreauth` / `createExtensionHold`: if `card.wallet.type` is apple_pay / google_pay → always `off_session: true` + `confirm: true`, never `use_stripe_sdk`, even when the client sends `supportsAuthentication`. Plain cards keep the on-session 3DS path.
- Wallet `authentication_required` / decline → `"Your Apple Pay card couldn't be used. Tap Apple Pay again or choose another card."` (Google Pay wording to match). No on-session retry.
- Funding unchanged: $1 hold only for `credit`; debit/prepaid full trip hold (wallet or not).
- Other charge sites (already off_session before / after):
  - Host accept `captureOrChargeBooking` — already `off_session: true` (unchanged)
  - After-trip / late-cancel / no-show via `chargeOffSession` — already `off_session: true` (unchanged)
  - Change card mid-trip `updateBookingPaymentMethod` — snapshot only, no charge (unchanged)
  - Extension (web + app) — went through `createExtensionHold` (now wallet-forced off_session)

## P1.5 (Apple Pay sheet “Payment failed”)
- Quinn (`cus_VkW22zaYutujKu`) ~Dec 9 20:39 Winnipeg / 02:39 UTC: SetupIntent `seti_1UkxGYBeaPQAEbXmwiql02re` was **created** (`usage: off_session`, `payment_method_types: ['card']`) and left in `requires_payment_method` with **no** `last_setup_error` and **no** `setup_intent.setup_failed` event — confirm never attached a PM. Classic client miss: `elements.submit()` before `createSetupIntent` / `confirmSetup`.
- Fix: submit first; Elements `paymentMethodTypes: ['card']` (drop `setupFutureUsage` — SI already has `usage`); show error under ECE + wire Change sheet `onError`. set-default still returns `walletType` from `card.wallet.type` for the “Apple Pay · Visa •••• xxxx” label.

## P1.2b (Apple Pay button on fedev Safari)
- Test domain `pmd_1Ukw5JBeaPQAEbXmZS5yhY76` was already `apple_pay.status=active` and `google_pay.status=active` (no `status_details`). Test payment-method config has both wallets `preference: on`.
- `/.well-known/apple-developer-merchantid-domain-association` was the SPA `index.html`. Stripe’s Payment Method Domains API verifies the domain itself, but the file is now the Stripe association file (not HTML), with an nginx exact location so the SPA fallback cannot swallow it.
- ECE: `applePay: 'always'` (Safari / simulator without a Wallet card), `googlePay: 'auto'` (only where the browser reports it — not iPhone Safari). `managementURL` is the current origin (`https://fedev.rentyourride.ca/profile/payments` on fedev). Dev builds log `[wallet] ECE ready` with which wallets `onReady` reports.

## P1.2 (copy)
- Payments / help / ToS: name-on-card rule is for cards only — “Apple Pay and Google Pay don't need this.” Add-card field hint unchanged.

## P1.1 (Claude fedev check)
- Checkout always shows wallet buttons at the top of Pay with (even with a saved Visa), then “or pay with card”, then the selected row.
- “or pay with card” / Payments hint only render when ECE `onReady` reports Apple Pay or Google Pay (footer lives inside `WalletExpressCheckout`).
- `deferredPaymentRequest.managementURL` → `https://www.rentyourride.ca/profile/payments`.
- `walletType` comes from Stripe `card.wallet.type` via set-default response (not `expressPaymentType`).
- `deferredPaymentDate` uses host reply deadline: instant → pickup; else `min(now+8h, pickup)`.
- Redeployed bedev API + fedev web after this pass.

## Claude QA
Test on **fedev** in Safari (Apple Pay) and Chrome (Google Pay): checkout, Payment methods, extension.
