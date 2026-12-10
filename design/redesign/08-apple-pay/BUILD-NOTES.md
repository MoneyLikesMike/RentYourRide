# 08 · Apple Pay & Google Pay — build notes

Branch `apple-pay` off `main`. **bedev + fedev only.** Do not ship App Store / TestFlight with `EXPO_PUBLIC_APPLE_PAY_ENABLED` on until Michael OK.

## P1 (website + API) — shipped on bedev/fedev

See prior notes below. Highlights: SetupIntent `usage: off_session`, wallet labels, ECE deferred merchant token on web, wallet holds always `off_session`.

## P2 (iPhone app) — this pass

### Stripe SDK upgrade
- **`@stripe/stripe-react-native` `0.45.0` → `0.77.0`**
- Newest that still fits **Expo SDK 53 / RN 0.79** without forcing Expo SDK 58 or Swift Package Manager + dynamic frameworks (`0.78+` defaults to SPM; `0.86+` requires Expo 58 / RN 0.87).
- Also added peer `react-native-webview@^13.13.2` (Connect / some Stripe sheets).

**Breaking / behaviour we checked (card form, PaymentSheet, 3DS, Connect):**
- **CardField / `confirmSetupIntent` (Add card):** still the supported path — no API renames required in `AddCardScreen` / `useSavePaymentCard`.
- **PaymentSheet:** unused in the app; no call-site changes. (Later `0.86` would require `captureMethod` — not relevant at 0.77.)
- **3DS:** still via Stripe’s native card / SetupIntent confirm UI; no app code change.
- **Connect onboarding:** app does not use RN `ConnectAccountOnboarding` / PaymentSheet Connect bank entry; host payouts stay on the existing web/API path. Upgrading past `0.52` also clears the known Android Connect bank-account PaymentSheet bug if we ever use it.
- **New Architecture:** `0.77` drops old-arch support — Expo 53 already runs new arch.
- **Apple Pay deferred MPAN / `deferredPaymentRequest`:** still **not** in `PlatformPay.PaymentRequestType` (only Recurring / AutomaticReload / MultiMerchant through `0.87`). App keeps **`PaymentType.Deferred` cart items** with label `Trip total (if approved)` and deferred date = host reply deadline. `managementURL` `https://www.rentyourride.ca/profile/payments` is ready when Stripe exposes a Deferred request type.

### App wiring (flag-gated)
- `hooks/useApplePayCheckout.js` — SetupIntent only; label from **set-default** (`walletType` + brand + last4) → `Apple Pay · Visa •••• 8789`; no hard-coded `last4: 'Pay'`.
- Official `PlatformPayButton` on **checkout**, **Payments** (“Add Apple Pay”), **extension** sheet; errors under the button (server wallet copy shown as-is).
- `utils/walletLabels.js` shared with receipt/extension copy.
- `PaymentMethodsContext` maps `walletType`.
- `EXPO_PUBLIC_APPLE_PAY_ENABLED` off → no button, no merchant entitlement plugin, same as today. Android never shows the wallet button.
- `plugins/withApplePayWhenEnabled.js` + Stripe plugin `merchantIdentifier` only when the flag is on.

### Dev install (Michael’s iPhone)
EAS profile `apple-pay-dev` (internal, bedev, flag on). Stripe publishable key must be `pk_test_…` (from local `.env` / EAS env).

```bash
# From repo root, with EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_… available to EAS
npx eas-cli login
npx eas-cli build --platform ios --profile apple-pay-dev
```

Install from the Expo build page QR / link on the phone (internal distribution). Or with the phone plugged in and trusted:

```bash
export EXPO_PUBLIC_APPLE_PAY_ENABLED=true
export EXPO_PUBLIC_API_URL=https://bedev.rentyourride.ca
# + pk_test key in .env
npx expo prebuild -p ios --no-install   # applies PassKit entitlement for this flag
cd ios && pod install && cd ..
npx expo run:ios --device
```

Do **not** submit this build to App Store / TestFlight.

---

## P1 notes (kept)

### API (`apps/api`)
- `POST /v1/payments/setup-intent` → `{ clientSecret }` with `usage: 'off_session'`.
- Methods + snapshots include `walletType`; admin/receipt labels via `formatCardLabel`.
- Wallet PMs always off_session on preauth / extension hold (P1.6).

### Website (`apps/web`)
- ECE `mode: 'setup'` + Apple Pay `deferredPaymentRequest` (paymentDescription, managementURL, trip total line).
- Checkout / Payments / extension wallet buttons.

### Domains
- Test: `fedev.rentyourride.ca`. Live domains prepared, not registered until Michael OK.
