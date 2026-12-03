# Section 5 · Notifications: settings, inbox and every event

Pictures: `reference-png/01a-notification-settings.png`, `01b-notification-settings-push-off.png`, `01c-notification-inbox.png`.

## 1. Screens

- **Profile → Notifications** = settings (`NotificationsScreen`, restyled to 01a).
  - *How we reach you*: Push, Text messages, Email. These are the three existing switches (`textNotif`, `emailNotif`, `pushNotif`).
  - *What you hear about*:
    - Trips and bookings: locked, "Always on".
    - Messages, Hosting, Reminders: switches, on by default.
    - News and offers: email only, **off by default**.
  - Footer: receipts, cancellations, safety and account messages still go by email.
  - Bell button top right → the inbox.
  - Show the Hosting row only to people who have at least one listing.
- **Push blocked by the phone** (01b). If `expo-notifications` `getPermissionsAsync()` is not granted:
  - show the orange banner with "Open iPhone Settings" (`Linking.openSettings()`)
  - replace the push switch with "Turn on".
  - Re-check when the app comes back to the foreground.
- **Home bell → inbox** (new `NotificationInboxScreen`, 01c). The bell currently opens the settings screen. Change it to open the inbox.
  - Rows grouped by Today / Earlier, with an unread dot, a type icon, title, line and time. Tapping a row opens the same screen its push opens (`utils/bookingPushRoute.js`).
  - "Mark all read". Gear → settings.
  - Unread count on the Home bell.

## 2. Settings model

Keep `notificationSettings.textNotif/emailNotif/pushNotif` as they are. Add:

| key | default | covers |
|---|---|---|
| `messages` | true | new messages from a host or guest |
| `hosting` | true | requests, reply reminders, instant bookings, extensions asked of you, guest check-in/out, listing review results, payouts sent |
| `reminders` | true | trip starts soon, return soon, review reminders, reviews received |
| `news` | false | marketing email (MailerLite) |
| `newsConsentAt` | null | timestamp and source (`app_settings`) when `news` is turned on, for CASL |

Rules in `notifyUser`:
- `transactional: true` still ignores everything.
- Otherwise a message goes out only if its **topic** is on *and* the **channel** is on.
- Trips and bookings and account/security messages have no topic switch, so they're always allowed. They still follow the channel switches, and **email is always sent for them**.
- `news` on → subscribe in MailerLite; off → unsubscribe. Never send marketing by text or push.

`GET/PATCH /v1/users/me/notification-settings` return and accept the new keys. Unknown or missing keys fall back to the defaults above.

## 3. In-app inbox records

Every `notifyUser` call that isn't an auth/OTP email also writes an `in_app_notifications` row:
- `type`, `title`, `body`, plus `bookingId`/`listingId`, and route data so the row opens the right screen.
- `dedupe_key` stops duplicates from retries.

Add `PATCH me/in-app-notifications/:id/read`, `POST me/in-app-notifications/read-all` and an unread count. Today only the host-cancel path writes in-app rows, so the inbox would be empty.

## 4. Event matrix

Channels: E email · T text · P push · I in-app. **Bold** = change from today.

### Guests
| event | method | topic | channels |
|---|---|---|---|
| Request sent | `bookingCreated` | trips | E T P **I** |
| Approved / instant booked | `bookingApproved` | trips | E T P **I** |
| Declined | `bookingDenied` | trips | E T P **I** |
| Request expired (card hold released) | `bookingRequestExpired` | trips | **E** T P **I** |
| Booking couldn't go through (licence/payment) | `savedRequestCancelled` | trips | **E** P **I** |
| Trip starts soon | `tripBeginningSoon` | reminders | E T P **I** |
| Checked in | `bookingCheckedIn` | trips | E T **P I** |
| Return soon | `tripEndingSoon` | reminders | E T P **I** |
| **Running late: 15 min past return, not checked out** | **new** `tripOverdue` | trips | **T P I** |
| Checked out / receipt | `bookingCheckedOut` | trips | E T **P I** |
| After-trip charges | `afterTripCharges` | trips | E P **I** |
| Host cancelled | `bookingCancelledByHost` + `notifyHostConfirmedTripCancelled` | trips | as today **+ I** |
| You cancelled: refund amount and when it lands | check `notifyHostConfirmedTripCancelled` sends the guest copy; add it if not | trips | E P I |
| No-show | `guestDidNotShow` | trips | P **E I** |
| Extension approved / declined | `extensionApproved/Denied` | trips | E T P **I** |
| Review reminder | `reviewReminder` | reminders | E **P I** |
| Host reviewed you | `reviewByHost` | reminders | E **P I** |
| New message | `newMessageFromHost` | messages | E T P **I** |
| Licence approved / denied | `licenseApproved/Denied` | account | as today **+ I** |
| **Invite credit earned / welcome credit added** | **new** `creditEarned` | account | **E P I** |

### Hosts
| event | method | topic | channels |
|---|---|---|---|
| New request | `bookingCreated` | hosting | E T P **I** |
| **Reply reminder: 2 h before `replyDeadline`, still pending** | **new** `requestReplyReminder` (expiry job) | hosting | **T P I** |
| Request expired | `bookingRequestExpired` | hosting | T P **I** |
| Instant booking | `bookingApproved` | hosting | E T P **I** |
| Guest cancelled a confirmed trip | `notifyHostConfirmedTripCancelled` | trips | as today **+ I** |
| Extension asked | `extensionCreated` | hosting | E T P **I** |
| Trip starts / ends soon | `tripBeginningSoon/EndingSoon` | reminders | E T P **I** |
| Guest checked in / out | `bookingCheckedIn/Out` | hosting | E T P **I** |
| **Guest running late** | **new** `tripOverdue` (host copy) | trips | **P I** |
| Guest reviewed you | `reviewByGuest` | reminders | E **P I** |
| New message | `newMessageFromGuest` | messages | E T P **I** |
| Listing approved / needs changes / unsnoozed | `listingApproved/Denied/Unsnoozed` | hosting | as today **+ I** |
| **Payout on the way** | **new** `payoutSent` (webhook `payout.created`/`payout.paid` on connected accounts) | hosting | **P I** |
| **Payout sent back by the bank** | **new** `payoutFailed` (webhook `payout.failed`) | account (always) | **E P I** |
| Payout setup / Stripe needs something | `payoutSetupNeeded`, `payoutRequirementDue` | account | P **E I** |

### Account and security (always on, email at least)
| event | method | channels |
|---|---|---|
| Card added | `newPaymentMethod` | E T P (as today) **+ I** |
| **Card removed** | **new** `paymentMethodRemoved` | **E I** |
| **Password changed** | **new** `passwordChanged` | **E** |
| **Email changed: notice to the old address** | **new** `emailChangedNotice` | **E** |
| **Phone changed** | **new** `phoneChanged` | **E** |

## 5. Push hygiene
- Register the Expo push token after sign-in and on every app start (already in `push-token.service.ts`; check that the app calls it). Remove the token on sign-out.
- When Expo returns `DeviceNotRegistered`, delete that token.
- Every push carries `data` that `utils/bookingPushRoute.js` can route. Add routes for the new types: payout → Payouts, credit → Credit earned, overdue → the trip, reply reminder → the request.

## 6. Tests
- Prefs: topic off blocks it; channel off blocks it; transactional ignores both; trips/account always email.
- Each new event fires once (dedupe), with the right copy and route.
- The reply reminder doesn't fire if the host already answered. The overdue alert doesn't fire if the trip was extended or checked out.
- Webhooks: `payout.failed` on a connected account finds the host by `account` and sends once.
