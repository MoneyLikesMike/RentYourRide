# W6 · Account (website, Stage 2)

Branch `web-redesign` (now based on what's live). Build and deploy to **fedev only**. The live site at www / app.rentyourride.ca gets this only on Michael's go, the same way Stage 1 went live.

**Why first:** every signed-in person lands on these pages, and they're still the old design.

**Product rules come from the app (Section 5, signed off Dec 3).** There's no single app SPEC file for these screens. The sources are:
- The app screens:
  - `AccountManagementScreen.js` (Profile hub)
  - `EditProfileScreen.js`, `ChangeAddressScreen.js`
  - `UserProfileScreen.js`
  - `ContactInformationScreen.js`, `ChangeEmailScreen.js`, `ChangePhoneNumberScreen.js`, `ChangePasswordScreen.js`
  - `DeleteAccountScreen.js`, `components/LogoutSheet.js`
  - `PaymentInformationScreen.js`, `AddPaymentMethodScreen.js`
  - `TravelCreditScreen.js`, `ReferralsCreditsScreen.js`, `YourInvitesScreen.js`, `CreditEarnedScreen.js`
  - `FavouritesScreen.js`
  - `NotificationInboxScreen.js`, `NotificationsScreen.js`
- The phone PNGs in `design/redesign/05-account/reference-png/`:
  - 00, 06a–06r: profile and account;
  - 02a–02g: payments and credit;
  - 03a–03e: invites;
  - 07a–07b: favourites;
  - 01a–01c: notifications.
- `05-account/NOTIFICATIONS.md`.
- The project doc `ryr-section5-decisions-dec3.md` (decisions 1–3).
- `../PARITY.md` section G (what the old web gets wrong).

The website calls the same endpoints with the same bodies as the app. If one is missing, list it under "Backend changes" and stop to ask.

**Boards (`reference-html/`):**
- WebProfile (hub; replace its old side nav with the account side list)
- WebPersonalInfo
- WebPublicProfile
- WebSecurity and WebSecurityStates (dialogs)
- WebAccountStates (email, password, phone, delete and log-out states)
- WebPayments and WebPaymentStates
- WebCredits
- WebInvite and WebInviteStates
- WebFavourites
- WebNotifications (inbox and bell menu)
- WebNotificationSettings

Phones (< 768) follow the app PNGs, with the tab bar on the hub. Dialogs become bottom sheets on phones.

**Board copy and design to correct:**
- **WebSecurity "Sessions"** (This browser / iPhone app). The API has no sessions list, so leave this section out.
- **WebPayments "Receipts · Download a PDF for any trip".** There's no PDF yet. Make it "Receipts · Every trip's receipt, in Trips" linking to `/profile/trips?tab=past`.
- **WebCredits "…not the trip fee, deposits or after-trip charges".** We take no deposits. Write "not the trip fee or after-trip charges".
- **WebInviteStates share text "Rent cars from people in Winnipeg".** Write "…across Manitoba and Saskatchewan".
- **WebProfile's old side nav** (Profile, Personal info, Payments, Messages, Your rides, Payouts). Use the new account side list instead (section 0).

Use the W1–W4 components. Don't make new versions of them.

## 0. Layout and URLs

**Account side list** (desktop, left; on phones these are the hub's rows):
1. Profile
2. Personal info
3. Login and security
4. Payments
5. Travel credit
6. Notifications
7. Favourites
8. Invite friends
9. Help (→ `/help`)

The hub also links to **Your rides** and **Payouts**. Those stay the old pages until W5; link to them as they are.

| Page | New URL | Old URLs to redirect |
|---|---|---|
| Profile hub | `/profile` | `/profile/overview` (own), `/home` if it shows the profile |
| Personal info | `/profile/personal-info` | `/profile/edit` |
| Your public profile | `/profile/public` | |
| Someone else's profile | `/u/:userId` | |
| Login and security | `/profile/security` | `/profile/account-settings`, `/profile/contact-information` |
| Payments | `/profile/payments` | `/profile/payment-information` |
| Travel credit | `/profile/credit` | |
| Invite friends | `/profile/invite` | `/profile/referrals-credits`, `/profile/referrals-&-credits` |
| Favourites | `/profile/favourites` | `/profile/favorites` |
| Notification settings | `/profile/notifications` | |
| Notifications inbox | `/notifications` | |

- Also find every account link the API's emails use (email change, password reset, delete confirmation, "card removed", etc.) and make each one land on the right new page. List them in BUILD-NOTES.
- Signed out → log in → back.

## 1. Profile hub (app 00 / 06a; WebProfile layout)
- **Header card:** avatar (the initials avatar when there's no photo), first name, "Lives in [city]", "Joined [year]", Edit profile, See your public profile.
- **"Add your driver's licence" card:** shown while the licence isn't verified, going to `/verify-licence`. That's the W1.1 to-do.
- **Verified items:** phone, email, driver's licence, each with a tick or "To do".
- **Activity:** reviews count and trips count, from the same calls the app uses.
- **Grouped rows** as in the app:
  - Account rows (the side list).
  - Hosting rows: "Your rides · 1 listed · 2 drafts" and Payouts.
  - Invite friends ("Give $25, get $25").
  - Help.
  - Log out.
- **Log out** opens the confirm dialog (WebAccountStates): "Log out? · Log back in anytime with Apple, Google or email." The old web logged out with no confirmation.

## 2. Personal info (WebPersonalInfo; app 06b, 06n)
- **Photo:** Change photo (`POST /v1/users/me/avatar`, resized in the browser) and **Remove** (`DELETE /v1/users/me/avatar`). On the old web, Remove did nothing; that live bug is fixed here.
- **First and last name:** locked once the licence is verified, with "Your name matches your driver's licence. To change it, message us from Help." The API enforces this too.
- **About you:** 500 characters with a counter. The old web allowed 2000.
- **Home address (Private):** the change dialog (WebSecurityStates "Change address") with Places, the same as the app's `ChangeAddressScreen`. Under it: "Only your city shows on your profile. If you host, it's your default pickup spot."
- **From your licence:** date of birth, licence province and expiry, Verified. Read-only, from the licence check.
- **Buttons:** See what others see, and Save. Save sends only the changed fields (`PATCH /v1/users/me`), then shows a toast.

## 3. Public profile (WebPublicProfile; app 06e)
- `/profile/public` is your own; `/u/:userId` is anyone's. Use the same endpoint the app's `UserProfileScreen` uses.
- **Shows:** first name, city, year joined, verified items, trips, reviews, rating, About, reviews (newest first, "See all"), and their **live** rides only (`RideCard` → listing).
- The old web hard-coded host reviews to an empty list. Show the real ones.
- **Footer note** (own profile only): "This is what hosts and guests see. Your last name, address and contact details stay private."
- **Link to it** from the host card on listings (W2), the guest card on host trip pages (W3), and the thread header (W4).

## 4. Login and security (WebSecurity, WebSecurityStates, WebAccountStates; app 06c–06m, 06r)
- **Sign-in details:**
  - **Email:** change with the link flow (`POST /v1/auth/change-email` → "Check your inbox" → `/confirm-email-change` → "Email updated"; also the expired-link state).
    - The old confirm page redirects to the iOS app scheme. On the web it must land on the website's "Email updated" page.
  - **Phone:** change with a texted code (send `channel` like the app; "Call me instead" works if the app supports it). States: wrong code, verified.
  - **Password:**
    - "Changed N ago", from `passwordChangedAt`.
    - Change: current + new, with live checks (8+ characters, different from current), and "Forgot your current password?" going to the reset flow.
    - **Apple- or Google-only accounts:** "You sign in with Apple, so there's no password · Add one". Same rule as the app: it needs a fresh Apple or Google sign-in from the last 10 minutes (`POST /v1/users/me/password`).
- **Connected sign-ins:**
  - Apple and Google: Connect (`POST /v1/users/me/link/apple|google`). Show the "connected" state and the error for "already used by another account".
  - **Remove the dead Facebook row.** That's the cutover item from Marketing.
- **Verification:** driver's licence status and expiry. Update opens the Didit check (`/verify-licence`). "Trips you've booked stay booked."
- **Safety note** from the board.
- **Log out** (the confirm dialog) and **Delete account:**
  - `GET /v1/users/me/deletion-eligibility` first.
  - Blocked: "Finish your trips first", with Go to trips.
  - Allowed: "Delete your account?" with the travel-credit-loss line if there's a balance. Then `DELETE /v1/users/me`, sign out and land on the homepage with a toast.
- The old web let people type a raw licence number next to Didit. Remove that.

## 5. Payments (WebPayments, WebPaymentStates; app 02a–02f)
- **Card list:** brand, last 4, expiry, Default pill. The ⋯ menu has:
  - **Make this my default** (toast "New default set").
  - **Edit billing details** (name and postal code).
  - **Remove card:**
    - Removing the default: "Mastercard •••• 5454 will become your default for new trips."
    - **Can't remove** when a trip needs the card (including the 24 h after-trip window): "This card is on a trip", with **Move the trip to [other card]** (`PATCH /v1/bookings/:id/payment-method`, which the old web lacked) / Keep this card.
- **Add a card:**
  - Stripe Card Element, the same SetupIntent flow as W2 checkout.
  - "Name on card · Must match your driver's licence".
  - "Make this my default".
  - Canada and postal code.
  - No PayPal. That was already removed in MK; check it stays gone.
- **Under the cards:** "Your default card is used for new trips. Each trip keeps the card it was booked with, for any after-trip charges."
- **Travel credit card** ($ balance, Manage → `/profile/credit`) and **Receipts** (→ Trips, past).
- Errors are shown as friendly messages, never raw API text. The old web showed raw text.

## 6. Travel credit (WebCredits; app 02g)
- **Balance:** "Comes off your next trip automatically".
- **"Use credit at checkout" switch:** do what the app's `TravelCreditScreen` does. If the app only keeps it on the phone, keep it in `localStorage` as the default for the W2 checkout toggle, and say so in BUILD-NOTES.
- **History from `GET /v1/referrals` (ledger):** invite earnings, used on a trip, welcome credit, returned after a cancel.
- **Rules text,** with the board fix (no "deposits").
- Invite friends CTA.

## 7. Invite friends (WebInvite, WebInviteStates; app 03a–03e)
- **Your link:** `https://www.rentyourride.ca/i/<code>` (use `publicWebOrigin`), with Copy link and **Share**. Share is `navigator.share` on phones; on desktop, a menu with Email, Text, Copy and More. The share text uses the corrected copy.
- **The 3 steps**, then Earned / Coming / Friends joined.
- **Your invites:** rows from `GET /v1/referrals` (joined, took first trip, credit coming, invited), with **Remind** where the app shows it, doing what the app does.
  - The old web hard-coded confirmed and pending to empty lists. Show the real data.
- **Credit earned:** when a new "credit earned" item shows up since the last visit, show the WebInviteStates "You got $25" celebration once. The app's credit-earned scene can be ported, or use the static art.
- Fine print as on the board.

## 8. Favourites (WebFavourites; app 07a–07b)
- A grid of `ListingCard` (with the heart, which removes it with an undo toast).
- Empty state (07b): "Click the heart on any ride to save it here", with Find a ride.
- Same `/v1/favorites` calls as the app.

## 9. Notifications

**Bell and inbox** (WebNotifications; app 01c; `NOTIFICATIONS.md`):
- **Header bell:** shows the unread count (`GET /v1/users/me/in-app-notifications/unread-count`, polled like messages, about 60 s, and when the tab regains focus). This brings back the bell that was hidden in W4.
- **Bell menu (desktop):** the latest 6, "Mark all read", "See all" → `/notifications`. On phones the bell opens `/notifications`.
- **Inbox:**
  - Today / Earlier.
  - Each row: unread dot, type icon, title, line, time.
  - Clicking a row marks it read (`PATCH …/:id/read`) and opens the same place its push opens. Use the W3 notification-link mapping.
  - Mark all read (`POST …/read-all`).
  - The gear goes to settings.
- **Footer:** "Pushes go to your phone; texts and email follow your notification settings."

**Settings** (WebNotificationSettings; app 01a):
- **How we reach you:** Push, Text messages, Email, the existing three switches.
  - The push switch controls phone pushes. The website has no web push, so say "On your phone, in the Rent Your Ride app".
  - Show the phone number and email they go to.
- **What you hear about:**
  - Trips and bookings: always on, locked.
  - Messages, Hosting, Reminders: on by default. Show Hosting only to people with a listing.
  - News and offers: email only, off by default. Turning it on records consent (`newsConsentAt`, source `web_settings`, or whatever the API expects), exactly as the app does.
- **Footer:** "Even with everything off, we still email receipts, cancellations and anything about your safety or your account."
- Same endpoints as the app (`GET/PATCH /v1/users/me/notification-settings`) with the topic keys. The old web's type was missing the topic keys.

## 10. Analytics

GA4, no personal data:
- `profile_updated` (fields changed: names of the fields only);
- `avatar_changed`, `avatar_removed`;
- `email_change_started`, `phone_changed`, `password_changed`, `password_added`;
- `signin_connected` (provider);
- `logout`, `account_deleted`;
- `card_added`, `card_removed`, `default_card_changed`, `trip_card_moved`;
- `invite_link_copied`, `invite_shared` (method);
- `notification_opened` (type), `notifications_read_all`;
- `notification_setting_changed` (key, on / off).

## Done when
- [ ] Every page matches its board at 1440 and the app PNG at 390, light and dark.
- [ ] Every old account URL redirects to its new page.
- [ ] Every email link from the API lands on the right page.
- [ ] On fedev against bedev, as Quinn (guest) and Dana (host):
  - [ ] Edit About, then save. Change and **remove** the photo.
  - [ ] The name is locked for a verified licence. The address change works.
  - [ ] Public profile shows real reviews and live rides. `/u/:id` works for another user.
  - [ ] Change email through the link (fedev landing, not the app scheme).
  - [ ] Change phone with a code, including the wrong-code state.
  - [ ] Change password. Add a password on an Apple-only test account, if one exists on bedev (otherwise note it).
  - [ ] Connect Google.
  - [ ] Delete account: blocked with an upcoming trip, allowed on a throwaway bedev account.
  - [ ] Log out confirm.
  - [ ] Add a card (Stripe test). Set default. Remove a non-default card.
  - [ ] "Can't remove", then move the trip to the other card.
  - [ ] Travel credit ledger matches `GET /v1/referrals`. Invite link copies, and the invites list shows real rows.
  - [ ] Favourites add and remove, and the empty state.
  - [ ] The bell count, menu and inbox work; clicking a notification opens the right page; mark all read.
  - [ ] Every notification switch saves. News records consent.
- [ ] Keyboard and screen-reader basics:
  - [ ] The side list is a nav.
  - [ ] Dialogs trap focus.
  - [ ] Switches are real switches with labels.
  - [ ] The bell announces its count.
- [ ] `npm run web:typecheck` passes.
- [ ] `W6-account/BUILD-NOTES.md` (main checkout) has screenshots in `build-png/`, "Backend changes" (if any) and "Ship at cutover" (what must be deployed for this to go live).
