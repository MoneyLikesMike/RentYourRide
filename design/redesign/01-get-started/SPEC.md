# Section 1 — Get started (3 steps to an account)

**Scope:** Welcome → Create account → Verify phone, plus Log in, the forgot / reset password screens, the terms sheet for new Apple/Google users, and the sign-up sheet guests see when they try to book.
**Look:** `reference-png/` (exact renders) and `screens/*.html` (open in a browser; Inspect any element for exact values; links between pages work).
**Tokens:** `../theme.js` → copy to `constants/theme.js`. Use tokens only, no hard-coded values.
**Rule:** keep every existing API call, validation, auth-context method, deep link and analytics event. Replace the UI only, except for the flow changes listed under each screen.

---

## The new flow

```
Launch video (keep LaunchSplashVideo as is)
  └─ Welcome
       ├─ Continue with Apple ─┐  (new user) ► Agree-to-terms sheet ─┐
       ├─ Continue with Google ┘  (returning user) ──────────────────┼──► Home
       ├─ Continue with email ─► Create account (terms checkbox) ───┤
       │                                                             └► Verify phone ──► Home
       ├─ Log in ─► Log in ──► Home   (Forgot password? ─► Forgot ─► Link sent)
       └─ Explore rides first ─► Home as a guest (no account)
                                   └─ book / save / message / list / open Trips, Messages or Profile ─► "Create an account" sheet ─► (same sign-up paths) ─► back to where they were

Reset link (deep link, existing) ─► Set new password ─► Password changed ─► Log in
                                                   └─► Reset link expired (invalid/expired token or no token)
```

**What changes compared with today:**
1. **Separate Create account and Log in screens** replace the LOG IN / SIGN UP tab toggle in `AuthScreen`. To avoid breaking navigation, keep the `AuthScreen` route but render only the screen for `route.params.tab` (`'signup'` → Create account, `'login'` → Log in), with no tab toggle and no logo header. Each screen links to the other.
2. **Verify phone becomes sign-up step 3** (it's only reachable from Profile → Contact information today). Reuse the existing logic from `AddPhoneNumberScreen` (number formatting, country, E.164 via `toE164`, `startPhoneVerification`) and `PhoneVerificationScreen` (code entry, verify, resend, `onPhoneVerified`). Number and code are **one screen with two steps** (see 4). Contact information must still open it for changing a number.
3. **The separate Terms screen is replaced by a required checkbox** (decided by Michael): "I agree to the Terms of Service and Privacy Policy." Both links open the website pages already used today: `https://app.rentyourride.ca/terms-conditions?section=terms-of-service` and `https://app.rentyourride.ca/terms-conditions?section=privacy` (move them from `TermsAndConditionsScreen.js` into a shared constant). Sign-up is impossible until it's ticked: on Create account (screen 2) and, for **new** Apple/Google users, on the Agree-to-terms sheet (screen 2b). Acceptance is **saved on the server** (see "Backend changes"). The Community Guidelines links stay on the website terms page.
4. **Guests can browse without an account** (decided by Michael): see screen 10 for the gate.
5. After phone verification, go straight to Home. There is no notification step in this flow.

---

## Shared building blocks (build these first, reuse everywhere)

| Component | Spec |
|---|---|
| **Button** (`components/ui/Button.js`) | Height 54, radius 999 (capsule), label `type.button` (Nunito 800, 17). Variants: `primary` (teal, white text), `dark` (night road, white; flips to white/ink at night), `secondary` (fill `#EEF8F8`, ink text, no border), `outline` (white, 1.5 `separator` border, ink text). Optional leading icon 20, gap 10. Press: scale 0.97 over 150 ms. Disabled: 40% opacity. Loading: spinner replaces label, same width. |
| **TextField** (`components/ui/TextField.js`) | Label **inside** the box, above the value. Box min-height 62, padding 8 / 16, radius 18, background `fill`, 2 px border: transparent / `focus` teal when focused / `error` red when invalid. Label `type.fieldLabel` (`textSecondary`), gap 2, value `type.fieldValue` (`text`). Optional trailing element (e.g. eye toggle 20, `textTertiary`). Helper or error text under the box: `type.helper`, padding 0 4, gap 6 (red for errors). Placeholders `textTertiary`. |
| **IconButton** | 40 × 40 circle, background `fill`, icon 20 in `text`. Back = chevron-left, Close = ×. |
| **ScreenHeader** | Row at top 54 (below status bar), height 44, padding 0 16, IconButton on the left. |
| **Title block** | Title Carter One (`type.screenTitleCompact` 28, or `screenTitle` 30 on Log in), subtitle `type.subtitle` in `textSecondary`, 8 below. Left-aligned on forms, centred on result screens. |
| **BottomActions** | Pinned to the bottom, padding 28 top / 20 sides / 34 bottom, gap 10. Background fades from transparent to `background` over the top 24 pt (no hairline). Sits above the keyboard (KeyboardAvoidingView). |
| **Entrance animation** | Title, subtitle, field group, actions each rise 18 pt and fade in over 700 ms (easing 0.2, 0.8, 0.2, 1), staggered 80 ms. Off when Reduce Motion is on. |
| **ResultScreen** | Header with back; centred column from top 190, padding 0 28, gap 20: illustration (168 × 168), title (Carter One 28, centred), subtitle (16, centred, `textSecondary`). Actions in BottomActions. |
| **Illustration** | See `illustrations/*.svg`: exact SVG and animation for the three illustrations in this section. Port with `react-native-svg` + Reanimated (same shapes, colours, timings). Reduce Motion: show the final frame. |

Form screens: content column starts at top 110, padding 0 20, gap 22 between title block and fields; fields gap 14.

---

## 1. Welcome — replaces `screens/WelcomeScreen.js`
Ref: `reference-png/01-welcome.png`, `screens/01-welcome.html`

- Full-screen teal (`heroBackground`). Status bar light.
- **Road scene** behind the top of the screen: full width, height 614 (from the top), animated sky (sun and clouds by day, moon and stars at night), parallax hills and road, car driving in place. **Tap the scene to make the car hop.** Build as `components/RoadScene.js` per `road-scene/ROAD_SCENE.md`. Values for this screen: `{ top: 0.5127, carSize: 64, sunX: 0.86, sunY: 0.28, clear: [0.1, 0.9] }`.
- **Text block**, centred, from top 70, padding 0 28, gap 18:
  - White logo, 44 high (`assets/logo-white.png`; same artwork as your existing white logo).
  - Title "Welcome to / Rent Your Ride" (line break after "to"), `type.heroTitle`, white.
  - Subtitle "Rent a diverse selection of vehicles from local hosts, or earn with your own." 16 / 24, `heroTextSecondary`.
- **Bottom panel**: white, top corners 28, `shadow.panel`, padding 22 / 22 / 30, gap 10:
  1. **Continue with Apple**: `dark` button, Apple logo (white). Hidden where `isAppleSignInAvailable()` is false (existing).
  2. **Continue with Google**: `outline` button, multicolour Google G.
  3. **Continue with email**: `primary` → Create account.
  4. "Already have an account? **Log in**": 15, `textMuted`, link `link` 800; 6 extra space above → Log in.
  5. "Just looking? Explore rides first": 14, Nunito 700, `textSecondary` → Home with no account (guest mode, see screen 10).
- Apple / Google use the existing `SocialAuthButtons` logic (`signInWithApple`, `signInWithGoogle`, cancellation handling, deletion-cancelled handling). **New users** (`isNewUser`) then get the **Agree-to-terms sheet** (2b), then **Verify phone**; returning users go straight to Home (or back to where a guest started).
- Entrance: logo, title, subtitle, then the three buttons rise in sequence.
- Remove the old Welcome background and art. Keep `LaunchSplashVideo` before this screen.

## 2. Create account — replaces the sign-up half of `AuthScreen` / `screens/SignUpScreen.js`
Ref: `02-create-account.png`

- Header: back → Welcome.
- Title "Create your account", subtitle "Takes less than a minute."
- **First name** and **Last name** side by side, equal width (`flex: 1` each, gap 10, both TextFields identical). Under them: "Exactly as it appears on your driver's licence." (`type.helper`, `textSecondary`). Both are required (existing validation).
- **Email** (keyboard email, autocomplete email, no autocapitalise).
- **Password** with eye toggle (show/hide). Under it, one live check: "At least 8 characters", an icon (14) plus text (13, Nunito 700): unmet = `textTertiary` grey dot, met = `success` deep-teal tick. **The rule is 8+ characters only** (Michael, Nov 25; matches the API, reset and website). No number or capital-letter rule.
- Bottom (BottomActions), from top to bottom:
  - **Terms checkbox row** (required): 24 × 24 box, radius 7, 2 px border. Unticked: white with `#C4C8CA` border. Ticked: teal fill and border with a white tick (14) that pops in (scale 0.4 → 1, spring, 250 ms). Label (14 / 20, Nunito 600, `textSecondary`) "I agree to the **Terms of Service** and **Privacy Policy**." Links Nunito 800 teal, open the website pages (in-app browser). The whole row toggles (except the links); gap 12; `accessibilityRole="checkbox"` with checked state.
  - **Continue** (primary): **disabled (40% opacity, not pressable) until the box is ticked**. Then existing `signUp({ email, password, firstName, lastName })` (+ terms acceptance) → **Verify phone** (replace the current navigate to `TermsAndConditionsScreen`).
- Refs: `02-create-account.png` (unticked, Continue disabled) and `02-create-account-ticked.png`. Interactive: `screens/02-create-account.html`.
- Errors: field border red, message under the field (e.g. "Enter your first name", "That email's already in use. Log in instead?" with "Log in" as a link).
- Keyboard: next/return moves through the fields; the last field submits.

## 2b. Agree to terms — new Apple / Google users (bottom sheet over Welcome)
Ref: `02b-agree-terms-sheet.png`, `02b-agree-terms-sheet-ticked.png`, interactive `screens/02b-agree-terms-sheet.html`
- Shown right after Apple/Google sign-in **when `isNewUser` is true** (also from the guest sheet). Not dismissible by swipe or back gesture.
- **Cancel** calls `logout()` from AuthContext (the half-created account stays on the server but is signed out) and returns to Welcome. Next time they sign in with Apple/Google the sheet appears again (see "Finishing sign-up after a restart").
- Sheet: white, top corners 28, scrim `scrim` over Welcome, padding 0 20 34, gap 18, handle on top.
- Account row: 44 mint circle with a deep-teal shield icon, then "Signed in with Apple" / "Signed in with Google" (13, 800, deep teal) over the email (13, 600, `textSecondary`). Hide the email if Apple hides it (private relay is fine to show).
- Title "One last thing" (Carter One 26), subtitle "Please agree to our terms to finish creating your account."
- The same terms checkbox row as screen 2 (15 pt label).
- **Agree and continue** (primary, disabled until ticked) → record acceptance → **Verify phone**.
- "Cancel" (14, 700, `textSecondary`, centred).

## 3. Log in — replaces the log-in half of `AuthScreen` / `screens/LoginScreen.js`
Ref: `03-log-in.png`

- Header: back → Welcome.
- Title "Welcome back" (Carter One 30), subtitle "Log in to pick up where you left off."
- **Apple** and **Google** side by side (flex 1 each, gap 10, height 54, **capsules**): Apple `dark` with logo, Google `outline` with G. Same handlers as Welcome. If Apple isn't available, Google is full width.
- Divider: hairline, "or" (13, Nunito 700, `textTertiary`), hairline, gap 12.
- **Email** and **Password** (eye toggle). "Forgot password?" right-aligned link (15, 800, teal) → Forgot password.
- Bottom: **Log in** (primary, existing login logic, loading state on the button). Under it: "New here? **Create an account**" (15, `textSecondary`) → Create account.
- Wrong credentials: both fields red border, one message under Password: "That email and password don't match."
- **No "Remember me"** (Michael, Nov 25): remove it. People stay logged in (existing session handling), and the fields support system password autofill: email `textContentType="username"` / `autoComplete="email"`, password `textContentType="password"` / `autoComplete="password"` (and `newPassword` on Create account and Set a new password). Remove any code that only served Remember me.

## 4. Verify phone (number + code, one screen) — new sign-up step; reuses `AddPhoneNumberScreen` + `PhoneVerificationScreen` logic
Ref: `04a-verify-phone-number.png`, `04b-verify-phone-code.png`, interactive `screens/04-verify-phone.html`

**Step A, number**
- Header: back.
- Title "Verify your phone", subtitle "We text you a one-time code. It keeps every guest and host real."
- Field: label "Mobile number" **above** the box (13, Nunito 700, `textSecondary`, gap 6). Box 54 high, radius 16, 2 px teal border while focused, padding 0 16. Left: calling code "+1" (17, 800) with a 1.5 px `separator` divider on its right (padding-right 10), tapping it opens the existing country picker (default CA). Then the number input (17, 600), existing NA mask "(204) 555-0142", keyboard phone-pad.
- **How-it-works animation** (mint card, radius 24, height 150, centred content, gap 14): a white notification bubble (radius 16, soft shadow) with a teal Messages-style icon (26, radius 8) and text "Messages · now" (12, 800) / "Your Rent Your Ride code is 482 913" (13, 600, `textSecondary`). It slides down and fades in, holds, then fades out (4 s loop). Under it six digit boxes (34 × 42, radius 10, white, 1.5 `separator` border) fill with 4 8 2 9 1 3 one after another (0.12 s apart). Caption under the card: "The code fills in by itself from Messages." (13, 600, centred). Exact timing: see the `bubble` and `dig` keyframes in `screens/04-verify-phone.html`.
- Bottom: **Text me a code** (primary) → `startPhoneVerification(e164)` → Step B on the **same screen** (cross-fade the content, ~250 ms). Invalid number: red border plus "Enter a valid mobile number."

**Step B, code**
- Title "Enter the code", subtitle "Sent to +1 (204) 555-0142. **Edit**". Edit (16, 800, teal) returns to Step A with the number kept.
- Six code boxes in a row (equal width, gap 8, height 58, radius 14, white, 1.5 `separator` border; the active box gets a 2 px teal border), digits `type.codeDigit`. Keep `textContentType="oneTimeCode"` / `autoComplete` (SMS autofill) and auto-submit at 6 digits (existing).
- Row under the boxes (14, 600, `textSecondary`): left "Didn't get it? Resend in 0:24" (live countdown from 30 s; at 0 it becomes a teal "Resend code" link using the existing resend). Right **"Call me instead"** (teal link): requests a voice call that reads the code (new `channel: 'call'`, see "Backend changes"). After tapping, the subtitle reads "Calling +1 (204) 555-0142…" and the same resend countdown applies. Hide the link if the API reports voice isn't available.
- Bottom: **Verify and continue** (primary; also auto-runs at 6 digits) → existing verify → Home.
- Wrong code: all boxes get red borders, the row shakes (0.5 s), message "That code didn't match. Try again." (14, 700, red, small info icon), boxes clear and focus returns to the first box.
- When opened from Contact information (changing number), same screen; after success go back to Contact information as today.

## 10. Create an account — guest gate (bottom sheet)
Ref: `10-guest-create-account-sheet.png`, `screens/10-guest-create-account-sheet.html`
- **Guest mode:** "Explore rides first" lands on Home with no account. Guests can search, filter, see results and open listings. Anything that needs an account opens this sheet instead of navigating: Reserve / request to book, favourite (heart), message host, list your ride / start earning, and the Trips, Messages and Profile tabs (show the sheet over the tab, or a tab-level empty state with the same buttons). Hide account-only cards (e.g. "Get verified now") for guests.
- Sheet: white, top corners 28, scrim over the current screen, padding 0 20 34, gap 10, handle, round close button (top right).
- Title (Carter One 26) depends on what they tapped: "Create an account to book" / "…to save rides" / "…to message hosts" / "…to list your ride" / "Create an account" (tabs). Subtitle: "Book rides, save favourites and message hosts. It takes less than a minute, and we'll bring you right back here."
- Buttons: **Continue with Apple** (dark), **Continue with Google** (outline), **Continue with email** (primary) → Create account. "Already have an account? **Log in**" (15).
- **Return the user to where they were** once they finish (sign-up incl. terms + phone, or log in): e.g. back to the listing with the Reserve action continued, or the ride favourited. Store the pending intent (route + params + action) **in memory** before opening auth; replay it after. It does not need to survive closing the app.

## 5. Forgot password — replaces `screens/ForgotPasswordScreen.js`
Ref: `05-forgot-password.png`
- Header: back → Log in.
- Title "Forgot your password?", subtitle "We'll email you a link to set a new one."
- **Email** field (focused on open; prefill from Log in if the user typed one).
- Bottom: **Send link** (primary) → existing `forgotPassword(email)` → **Reset link sent**. Show the same next screen whether or not the email exists (the copy is written for that).

## 6. Reset link sent — new ResultScreen (replaces the in-place success message)
Ref: `06-reset-link-sent.png`, illustration `illustrations/reset-link-sent.svg`
- Illustration: envelope; the letter rises out and its button gets tapped (shows the user what to do next). 4.8 s loop.
- Title "Check your email", subtitle "If there's an account for that address, a reset link is on its way."
- Actions: **Open Mail** (primary; iOS `Linking.openURL('message:')`, Android mail-app intent; hide if it can't open) and **Back to log in** (secondary).

## 7. Set a new password — replaces `screens/ResetPasswordScreen.js` (opened by the existing reset deep link with `token`)
Ref: `07-set-new-password.png`
- Header: back.
- Title "Set a new password", subtitle "Make it at least 8 characters."
- **New password** (focused, eye toggle) and **Confirm password**. Mismatch: red border on Confirm plus "Passwords don't match."
- Bottom: **Save password** → existing `resetPassword(token, newPassword)` → **Password changed**.
- Invalid/expired token from the API, **or no token at all** → **Reset link expired** (instead of the inline error text).

## 8. Reset link expired — new ResultScreen
Ref: `08-reset-link-expired.png`, illustration `illustrations/reset-link-expired.svg`
- Illustration: a chain link pulls apart, with a clock badge. Warm (warning) plate.
- Title "Reset link expired", subtitle "Request a new one and use it soon after."
- Actions: **Send a new link** (primary) → Forgot password. **Back to log in** (secondary).

## 9. Password changed — restyle `screens/PasswordChangeSuccessScreen.js`
Ref: `09-password-changed.png`, illustration `illustrations/password-changed.svg`
- Illustration: the padlock shackle snaps shut, then the check badge pops in.
- Title "Password changed", subtitle "Use it next time you log in."
- Action: **Done**. After the reset flow → Log in. After changing the password in Settings (existing use of this screen) → go back as today.

---

## Backend changes (apps/api) needed for this section
1. **Terms acceptance:** add `terms_accepted_at` (timestamptz, nullable) and `terms_version` (text) to `users`. `POST register` requires `acceptedTerms: true` (400 without it) and stores both. New authenticated endpoint (e.g. `POST /v1/auth/accept-terms`) for Apple/Google users; the terms sheet calls it. Return `termsAcceptedAt` on the current-user payload. **Backfill existing users** with `terms_accepted_at = created_at` (they accepted in the old flow), so they're never asked again.
2. **Finished sign-up flag:** add `onboarding_completed_at` (timestamptz, nullable) to `users`; set it when phone verification succeeds in the sign-up flow. Backfill existing users with `created_at`. Return it on the current-user payload.
3. **Voice codes ("Call me instead"):** the API sends codes with AWS End User Messaging (`@aws-sdk/client-pinpoint-sms-voice-v2` in `auth/sms.service.ts`). Add `channel: 'sms' | 'call'` to start-phone-verification. For `call`, use `SendVoiceMessageCommand` from the same SDK with spoken digits ("Your Rent Your Ride code is 4, 8, 2, 9, 1, 3. Again: 4, 8, 2, 9, 1, 3."), from a voice-capable origination number in a new env var (e.g. `SMS_VOICE_ORIGINATION_IDENTITY`). Same code, expiry and rate limits as SMS. Expose whether voice is configured so the app can hide the link. **Michael:** the AWS phone number must have voice enabled (check in the AWS End User Messaging console).
4. Keep the password rule at 8+ characters (unchanged).

## Finishing sign-up after a restart
Sign-up and Apple/Google sign-in log the person in immediately, so the app must finish sign-up on the next launch if they quit halfway. On launch and after any sign-in, when a user is logged in:
- `termsAcceptedAt` is empty → show the Agree-to-terms sheet (over Welcome) before anything else.
- otherwise `onboardingCompletedAt` is empty → open Verify phone (no back button; a small "Log out" link instead).
- otherwise → Home (or the guest's pending intent).
Existing users are backfilled (see above), so they go straight to Home.

## Website
The website sign-up gets the same checkbox (already in the design canvas). It's not part of these app prompts; it'll come with the website section.

## Night mode
Every screen follows the device setting via `useThemeColors()`. Welcome at night: hero `#1B3438`, road scene `night: true` (moon and stars). Bottom panel at night: `background` (`#17252A`, a step darker than the hero so it still reads as a panel) with the same 28 top corners and `shadow.panel`; Apple button white with an ink logo (`dark` variant flips by itself), Google `outline` on `surface`, Continue with email stays teal, the two text links use the dark `textMuted` / `link` / `textSecondary` tokens. Status bar light in both modes. Form screens: `background` night road, fields `fill #24403F`, Apple button flips to white with an ink logo.

## Accessibility
- Every button and link has an accessibility label; the road scene is hidden from screen readers (`accessible={false}`, `importantForAccessibility="no-hide-descendants"`).
- Tap targets ≥ 44 pt. Fonts scale with Dynamic Type up to at least 1.3×; layouts scroll instead of clipping.
- Reduce Motion: no rises, loops or parallax; the road scene shows a still frame.

## Decisions (Michael, Nov 25)
1. **Terms:** required checkbox on Create account and on the new Apple/Google user sheet; links go to the website Terms of Service and Privacy Policy. The separate Terms screen goes away from the sign-up flow.
2. **Guests:** browsing without an account is allowed. Account-only actions open the "Create an account" sheet (screen 10).
3. **Voice codes:** keep "Call me instead" (needs the backend change above).
4. **Password rule:** 8+ characters only, no number rule (matches the API).
5. **Remember me:** dropped; rely on staying logged in plus system password autofill.
6. **Interrupted sign-up:** resumes on next launch (see "Finishing sign-up after a restart"). Guest pending intent: memory only.
