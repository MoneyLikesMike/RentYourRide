# 08 · Apple Pay & Google Pay (P1)

**Branch:** `apple-pay` (off `main`). **Environments:** bedev API + fedev website only. Production live domains prepared but not registered until Michael OK.

## Product decisions (Michael)

- Platforms: **iPhone app + website**. Google Pay on the **website only**.
- Wallet is **saved** as the guest’s payment method (SetupIntent / Express Checkout in `setup` mode). **No pay-in-full** Apple Pay path.
- Buttons at: **checkout**, **Payment methods**, and **extension payment**.
- After the wallet sheet, the guest sees e.g. `Apple Pay · Visa •••• 4242` selected and uses the normal Request / Book button.

## API

- `POST /v1/payments/setup-intent` → `{ clientSecret }` with `usage: off_session`, `payment_method_types: ['card']`, creates the Stripe customer if missing.
- `GET /v1/payments/methods` returns `walletType` (`apple_pay` / `google_pay`) plus brand + last4.
- Set-default and booking `selectedPaymentMethod` snapshots accept wallet PMs (include `walletType`).
- Preauth / `captureOrChargeBooking` / extension / after-trip unchanged beyond using `card.funding` on wallet cards. Specs cover wallet → $1 hold → accept once; extension hold; after-trip charge.
- Admin trip + receipts: `Apple Pay · Visa •••• 4242` / `Google Pay · …`.

## Website

- Express Checkout Element: `mode: 'setup'`, `currency: 'cad'`, `setupFutureUsage: 'off_session'`.
- Apple Pay deferred merchant token: “Rent Your Ride — charged when your host accepts”, trip total as an info line. Google Pay on.
- Official wallet buttons only where supported; dark-mode variant.
- Checkout: wallets at top of payment step, then “or pay with card”.
- Payment methods: Add Apple Pay / Add Google Pay next to Add card; wallet rows with mark, default, remove.
- Extension: uses wallet default; wallet button to switch / add.

## Domains

- **TEST:** register `fedev.rentyourride.ca` via Stripe Payment Method Domains API.
- **LIVE (prepare only):** `www.rentyourride.ca`, `app.rentyourride.ca`, `rentyourride.ca`.

## App (prepare only — do not ship)

- Replace `useApplePayCheckout.payForBooking` with SetupIntent (`usage: off_session`). Keep behind `EXPO_PUBLIC_APPLE_PAY_ENABLED`.
- Deferred MPAN: see BUILD-NOTES for stripe-react-native version notes.

## Design canvas

Build screens to match the **Apple Pay & Google Pay** boards on the design canvas.
