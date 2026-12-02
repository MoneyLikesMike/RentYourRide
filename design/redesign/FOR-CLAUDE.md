# For Claude — how we build your designs

Your flow and your visuals are what get built. Cursor does not redesign them. Michael wants one product: the screens and steps in this folder, wired to the app that already exists.

Section 1 is already decided. The flow in `01-get-started/SPEC.md` and the pictures in `reference-png/` and `screens/*.html` are the ones to implement. Welcome through guest mode and forgot / reset password are in the app. Read “Section 1 status” below before drawing anything new.

The app lives in `/Users/michaelokoye/RentYourRide` (this folder is already shared with your Claude desktop chat). Do not design against the worktrees under `.worktrees/`.

## What the app is

Rent Your Ride is a car-sharing app. People who rent are **guests**. People who list cars are **hosts**. Never “renter”, “owner”, “driver”, or “customer” in copy. “Driver’s licence” is fine.

The iOS app is bare React Native 0.79 with Expo SDK 53. Screens are JavaScript files in `screens/`. Navigation is React Navigation in `navigation/AppNavigator.js`. Data comes from a Nest API (`apps/api`, routes under `/v1`). The dev app talks to `https://bedev.rentyourride.ca`. The App Store app talks to `https://backend.rentyourride.ca`. Do not mix those.

Sign-in is Apple, Google, or email and password. There is no Facebook login. Phone codes are SMS today. Licence checks stay on the existing Didit flow. Payments stay on the existing Stripe flow. Maps go through the API, not a key in the app.

After the launch video, a logged-out person sees Welcome. A logged-in person sees Home. Home has four tabs: Home, Trips, Messages, Profile. Listing a car and getting paid are separate stacks (`ListRideStack`, `GetPaidStack`), not extra tabs.

## What you can change, and what you must keep

Change the look, and change the flow only where a SPEC says so. Keep the existing API calls, auth methods, validation, navigation route names, deep links, and analytics.

Auth methods that already exist and should be reused, not replaced: `signUp`, `signIn`, `signInWithApple`, `signInWithGoogle`, `signOut` on `useAuth()`. Password reset uses `forgotPassword` / `resetPassword` and the existing reset deep link. Phone verification uses `startPhoneVerification` and the existing code check. Sign-up and Apple/Google sign-in log the person in immediately, before phone verification finishes. That is why an interrupted sign-up has to resume on the next launch (already decided in `01-get-started/SPEC.md`).

If a design needs data or a route the app does not have, write that as an open decision for Michael. Do not invent a new API in the mock and assume it exists.

## What is already built

Shared pieces, in `components/ui/`, reused by every later screen:

- `Button` — capsule, 54 tall. Variants `primary`, `dark`, `secondary`, `outline`. Press scales to 0.97. Disabled is 40% opacity. Loading keeps the label width and shows a spinner.
- `TextField` — label inside the box. Tapping anywhere in the box focuses it. `error="message"` shows the message. `error={true}` is a red border with no message.
- `IconButton` — 40 circle, back or close. Press scales to 0.94.
- `ScreenHeader`, `TitleBlock`, `BottomActions`, `ResultScreen`.
- `useRiseIn` — 18pt rise, 700ms, 80ms stagger. Reduce Motion jumps to the finished frame and remembers that choice for the next screen.

`BottomActions` already sits above the keyboard and fades with a 24pt gradient. Do not specify a separate KeyboardAvoidingView on each screen.

Tokens are in `constants/theme.js` (copied from `design/redesign/theme.js`). No hard-coded colours, fonts, radii, or sizes in redesigned screens. Every button and chip is a capsule. Teal `#3AAFA9` for primary buttons. Yellow `#FBAF5D` for highlights only, never buttons. Carter One for main titles and prices. Nunito for everything else. Light and dark follow the phone via `useThemeColors()`.

Section 1 decisions Michael already made are at the end of `01-get-started/SPEC.md`. Do not reopen them: password is 8+ characters only, Remember me is gone, terms are a required checkbox saved on the server, Cancel on the terms sheet logs out, voice codes use AWS SendVoiceMessage, guest browsing is allowed, guest intent is memory only.

The dev-only UI kit (`screens/RedesignUiKitScreen.js`) is how we look at these pieces. It is not a product screen. It opens first only when Metro is started with `EXPO_PUBLIC_UI_KIT=1`.

## How we work together

You own the design folder. For each section:

1. Write `design/redesign/<section>/SPEC.md` the way `01-get-started/SPEC.md` is written: the flow, which existing screen file each design replaces, what behaviour stays, and what behaviour changes.
2. Add reference PNGs at 390×844 @2x, and HTML pages we can open and inspect.
3. Name the real screen file. Example: “replaces `screens/WelcomeScreen.js`”. If it is a new screen, say which existing route it hangs off.
4. Flag anything that needs a new API, a new database column, or a change to who is allowed to do something. Put those under “Backend changes” or “Decisions”. Do not bury them in a mock.
5. Leave the components above alone unless a screen truly cannot be built with them. If you need a new shared piece, specify it once in the SPEC, not once per screen.

Cursor then implements that section in the app, compares it with your PNGs in light and dark, and writes what differed in `design/redesign/<section>/BUILD-NOTES.md`. Read that file before you revise the section or start the next one. If a note says the API cannot do what the mock shows, change the design or ask Michael. Do not draw the same impossible step again.

Cursor will not restyle a screen until its SPEC and PNGs are in this folder. You will not get a faithful build from a chat description alone.

## Section 1 status

Updated Nov 25, after Michael tested sign-up on the simulator. Do not redraw screens 1–4. Differences are in `01-get-started/BUILD-NOTES.md`.

**In the app and checked by Michael**

- Road scene and Welcome (screen 1), including day and night. Sun rays match `roadScene.web.js`.
- Create account (screen 2), with the required terms checkbox. Continue stays off until it is ticked. Email sign-up sends `acceptedTerms: true`.
- Agree-to-terms sheet (screen 2b) for Apple and Google. Cancel signs out. Signing in again shows the sheet until the server has a terms timestamp.
- Log in (screen 3). Remember me is gone. Wrong email and password turn both fields red.
- Verify phone (screen 4), one screen, number then code. After the code is accepted, the app opens Home. Michael confirmed that. There is no notification step. He asked for it to be removed. Do not add it back.
- Restart gate: unfinished terms reopen the sheet; unfinished phone verification opens Verify phone with Log out and no back button. Existing accounts were backfilled, so they go Home.
- Contact information opens the same Verify phone screen and returns there.
- Terms and the finished-sign-up time are stored on the dev API (`https://bedev.rentyourride.ca`). `POST /v1/auth/accept-terms` is live. Register without `acceptedTerms: true` returns 400.
- Forgot password, Reset link sent, Set a new password, Reset link expired, and Password changed (screens 5–9). Same forgot and reset API and the same reset deep link. A missing or expired token opens Reset link expired. Changing a password in Contact information still uses Password changed and then returns there.
- Guest mode (screen 10). “Explore rides first” opens Home with no account. Search and listings stay available. Reserve, favourite, message, list your ride, and the Trips, Messages, and Profile tabs open the Create an account sheet. The pending action is kept in memory and replayed after sign-up (terms and phone) or log in. It is cleared if they close the sheet, sign out, or restart the app. “Get verified now” stays hidden when there is no account.

**Not built yet**

1. A full pass of the new screens in light and dark, large text, and Reduce Motion (Prompt 7) has not been done. Michael has checked the sign-up path through to Home. He has not yet confirmed guest mode or forgot / reset on the simulator.

**Do not treat these as missing screens**

- “Call me instead” is built and hidden. The dev secret has no voice-capable number yet, so the link stays off until Michael enables voice on the AWS number.
- The old notification page is not part of this flow. It is no longer registered in navigation.
