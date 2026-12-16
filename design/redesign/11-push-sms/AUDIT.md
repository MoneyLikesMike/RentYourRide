# RYR: push and text message audit (Dec 15, 2026)

What the live code on `main` sends today, what's wrong, and what each push and text should be. This is the companion to the email audit (`ryr-email-audit-dec14.md`). Sources: `apps/api/src/notifications/notifications.service.ts` (59 send calls), `sms-copy.ts`, `trip-push-copy.ts`, `guest-notice-copy.ts`, `extension-notice-copy.ts`, `merge-notice-copy.ts`, `trip-reminder.scheduler.ts`, `expo-push.service.ts`, and the app's `App.js` + `utils/bookingPushRoute.js`.

## The big problems

1. **About half the pushes reuse the old text message.** When a push has no text of its own, the code sends the SMS copy, so the lock screen shows a title of "Rent Your Ride" and a body starting "Rent Your Ride: …". That's the app name twice, wording from the old app, and no car, dates or next step. Affected: booking request (guest), trip confirmed (host), request declined (host), checked in (host), trip starting soon (both), trip ending soon (host), new message (both), licence approved/declined, listing approved/declined, new payment method, request expired (host).
2. **A dozen pushes open nothing when tapped.** They carry no trip or screen, so the app just opens wherever it was. That includes **new messages**, which should open the chat, plus trip confirmed (host), declined (host), checked in (host), trip starting soon, licence and listing results, and new payment method.
3. **Tapping a push when the app is closed probably goes to Home.** The tap handler is only attached after sign-in finishes loading, and the app never asks iOS for "the notification that launched me" (`getLastNotificationResponseAsync`). Check this on a real iPhone.
4. **Instant Book hosts get the wrong message.** An Instant Book booking only fires "approved", so the host's push and text say "You have successfully confirmed Amara's booking request". The host confirmed nothing, and no "New booking" alert exists.
5. **People get pushes and texts about what they just did themselves.** For example, "You sent a reservation request", "You Denied Amara's Booking Request", "You have successfully checked in", "You sent a trip extension request" and "You denied the extension". Each of those texts costs money and adds noise. The email receipt is enough.
6. **The text copy is out of date.**
   - "You'll get a response within 24 hours" is wrong: hosts have 8 hours.
   - It says "license", where the app says "licence".
   - "You Denied … Booking Request" is in title case.
   - "doesn't work for Dana" and "Get ready to experience Rent Your Ride!" read awkwardly.
   - Most texts have no car, dates or link.
7. **Texts go out for about 25 events, on by default for everyone.**
   - A text is sent for every chat message, with the full message inside. Long or emoji messages split into 2–3 paid parts, and it puts private chat text into SMS.
   - Credit earned, listing approved and "checked out" don't need a text.
8. **Texts aren't in admin's "Notifications sent".** The send result for a text is never recorded, the same gap email had before today's fix. There's also no way to tell whether production texts are actually being delivered.
9. **Reminder timing overlaps.**
   - "Trip starting soon" fires the first time a trip is within 24 h, so a trip booked 3 hours ahead gets it right after "Trip confirmed".
   - "Trip ending soon" also fires within 24 h of the end. For a 1-day trip that's at pickup, and then the 2 h and 30 min reminders arrive too.
10. **No push for:** check-in opening (1 h before pickup), review reminders, reviews received, or a new Apple or Google sign-in being connected.

## Rules for every push

- **Title:** what happened, in 2–5 words ("New request · Escape", "Trip confirmed", "Dana").
- **Body:** who, the car, when, and the next step, in 110 characters or fewer so it fits two lock-screen lines.
- **No "Rent Your Ride:" prefix.** iOS already shows the app name and icon.
- **Every push carries `{type, bookingId|listingId|conversationId, role}`**, so a tap opens the right screen. The default is the trip.
- **Only notify the other person**, not the one who acted. Security notices are the exception.
- **Same names as the emails:** Trip fee (guest), Service fee and You earn (host), licence, 8 hours.

## Rules for every text

**Confirmed Dec 15 (Michael):**
- **Push first, text as backup.** A text goes out only when that person can't get the push: no push token, push off in the app, or iOS notifications off.
- **Always text,** even with push on: phone verification codes, and a host cancelling within 48 h of pickup.
- **Chat messages** (backup text only, unread after 10 minutes, at most one per conversation per hour): "Rent Your Ride: Dana: "Hi! The keys are in the lockbox..." Reply: {link}". That's the sender's name, a preview of up to 60 plain characters, then the link.
- **A short link in every text** (`rentyourride.ca/t/RYR-4F69`), opening the trip in the app if installed, otherwise the website.
- **STOP, START and HELP replies** are handled and synced with the app's Text toggle. STOP turns Text off; START turns it back on; HELP replies with the support email and phone number. Carrier opt-outs on the sending number are honoured too.
- **The first text to a number** says so: "Rent Your Ride: You'll get trip texts here. Reply STOP to opt out, HELP for help."

**Which events can text** (only as backup unless listed above): new request, the request outcome, booking confirmed, check-in open, late return, cancellations, extensions, after-trip charges, no-show, money problems and security.
- **Format:** start "Rent Your Ride:", then one sentence with the car, dates or time, then a short link. Keep it under 160 characters so it's one part.
- **Plain characters only:**
  - no en dashes (–); use "-"
  - no curly quotes (’); use '
  - no emoji
  
  One such character switches the whole text to a format that fits only 70 characters per part, so it costs 2–3 times as much. Names and messages count too, so strip or replace those characters.
- **A short link** like `rentyourride.ca/t/RYR-4F69`, redirecting to the trip on web, or the app when installed. This needs a new `/t/:code` route.
- **Log every text** in Notifications sent: sent, failed with reason, off, or no phone.
- **Opting out:** make sure STOP replies are honoured (End User Messaging opt-out list on the sending number), and that the app's Text toggle and STOP stay in sync.

## Event by event

G = guest, H = host. "—" means don't send. Sample names: Amara (guest), Dana (host), Escape (car).

### Booking

| Event | To | Push: title / body / opens | Text | Change |
|---|---|---|---|---|
| Request sent | G | — | — | Remove (actor; email covers it). Today: push + SMS with "24 hours". |
| Request sent | H | **New request · Escape** / "Amara wants Dec 3 – 5. Reply by 8:14 PM · you earn $174.00." / host request | "Rent Your Ride: Amara wants to book your Escape, Dec 3-5. Reply by 8:14 PM or the request is cancelled. {link}" | New copy; push has data today but no title. |
| Reply reminder (2 h left) | H | **Reply soon** / "Amara's request for your Escape closes at 8:14 PM." / host request | same as push, with link | Keep; tidy copy. |
| Host accepts | G | **Trip confirmed** / "Dana accepted your request for the Escape, Dec 3 – 5. Tap to see pickup details." / trip | "Rent Your Ride: You're booked! Dana's Escape, Dec 3, 10:00 AM - Dec 5. Check-in opens 1 hour before pickup. {link}" | Push OK; new SMS. |
| Host accepts | H | — | — | Remove (actor). |
| **Instant Book booked** | H | **New booking · Escape** / "Amara booked Dec 3 – 5. You earn $174.00." / host trip | "Rent Your Ride: Amara booked your Escape, Dec 3, 10:00 AM - Dec 5. {link}" | **New.** Today it says "You have successfully confirmed…". |
| Instant Book booked | G | **Trip confirmed** / "You're booked in Dana's Escape, Dec 3 – 5. Tap to see pickup details." / trip | same as accept | **Fix:** today it says "Dana confirmed your trip" even though nobody confirmed it. |
| Host declines | G | **Request declined** / "Dana can't host your trip in the Escape. You weren't charged." / trip | "Rent Your Ride: Dana can't host your Escape trip, Dec 3-5. You weren't charged. Find another ride: {link}" | Push OK; new SMS. |
| Host declines | H | — | — | Remove (actor). |
| Request expires | G | **Request expired** / "Dana didn't reply in time for the Escape. You weren't charged." / trip | "Rent Your Ride: Dana didn't reply in time for the Escape, Dec 3-5. You weren't charged. {link}" | Push OK; new SMS. |
| Request expires | H | **Request expired** / "Amara's request for your Escape expired before you replied." / host trips | — | Push uses SMS text today; drop SMS. |
| Saved request cancelled (licence/payment) | G | **Request cancelled** / existing reason / trip | keep, tidy | OK |

### Trip

| Event | To | Push | Text | Change |
|---|---|---|---|---|
| Trip tomorrow (24 h) | G | **Trip tomorrow** / "Dana's Escape, Thu, Dec 3, 10:00 AM. Check-in opens 1 hour before." / trip | — | New copy + data. Skip if booked under 24 h before pickup. |
| Trip tomorrow | H | **Amara picks up tomorrow** / "Your Escape, Thu, Dec 3, 10:00 AM." / host trip | — | New copy + data; drop SMS. |
| **Check-in open (1 h before)** | G | **Check-in is open** / "Pickup at 10:00 AM. Take the photos and sign before you drive." / check-in | "Rent Your Ride: Check-in for Dana's Escape is open. Pickup at 10:00 AM. {link}" | **New.** |
| Guest checked in | H | **Trip started** / "Amara checked in to your Escape. Returns Sat, Dec 5, 10:00 AM." / host trip | — | New copy + data; drop SMS. |
| Guest checked in | G | — | — | Remove SMS (actor). |
| Trip ending soon (24 h) | G/H | Old-Terms trips only, and only for trips of 2+ days | — | New-Terms trips use the 2 h / 30 min reminders. Drop SMS. |
| Return 2 h / 30 min | G | as designed (PushGuestLock board) | 2 h: — · 30 min: — | Text only the late notice and follow-up (cost). Today 30 min sends a text. |
| Late (grace ended) | G/H | as designed | G: yes (policy copy) · H: — | OK |
| 2 h late follow-up | G | as designed | yes | OK |
| Guest checked out | H | **Ready for your inspection** / existing / inspection | — | Push OK; drop SMS. |
| Guest checked out | G | — | — | Remove SMS (actor). |
| After-trip charges | G | existing / charges | "Rent Your Ride: Dana added $33.00 in after-trip charges. See the photos or ask for help within 48 hours: {link}" | Add SMS (money). |
| No-show | G | existing | "Rent Your Ride: You didn't show up for your Escape trip. You were charged $63.80, like a late cancellation. Message us within 24 hours if that's wrong." | Add SMS. |

### Extensions and merges

| Event | To | Push | Text | Change |
|---|---|---|---|---|
| Extension requested | H | existing ("Amara wants to extend") / host extension | "Rent Your Ride: Amara wants your Escape until Fri, Dec 11, 2:30 PM. Reply before Dec 10, 2:30 PM. {link}" | New SMS. |
| Extension requested | G | — | — | Remove SMS (actor). Today: "This is not a confirmed booking yet". |
| Approved | G | existing **Trip extended** | "Rent Your Ride: Dana approved. Your trip now ends Fri, Dec 11, 2:30 PM." | New SMS. |
| Declined | G | existing | "Rent Your Ride: Dana can't extend this time. Return by Thu, Dec 10, 2:30 PM." | New SMS. |
| Declined | H | — | — | Remove SMS (actor). |
| Instant extension | G/H | existing | — | OK |
| Trips combined | G | **Your trips are combined** / "Your trip now ends Wed, Apr 14, 10:00 AM. Extra charge: $63.80 for the gap." (or "No extra charge.") / the "Your trips are combined" screen | — | **Fix:** the title today is "We combined your trips" and the body repeats it. Match the app popup title. |
| Trips combined | H | **Amara's trips are now one** / "You earn $43.50 more for the days in between." (or "Your earnings stay the same.") / host trip | — | **Fix:** the body today repeats the title and uses a semicolon. |

### Cancellations

| Event | To | Push | Text | Change |
|---|---|---|---|---|
| Host cancels | G | existing **Trip cancelled** | "Rent Your Ride: Dana had to cancel your Escape trip, Dec 3-5. You'll get a full refund. {link}" | **Add SMS**: today the guest gets no text when the host cancels. |
| Host cancels | H | — | — | The confirmed-trip cancel path (SMS outbox with retries) also texts the host when the host cancelled it themselves. Skip the actor. |
| Guest cancels (confirmed) | H | existing | existing SMS outbox (retries), tidy copy: "Rent Your Ride: Amara cancelled their Escape trip, Dec 3-5. Your calendar is open again." | OK; good pattern. |
| Guest cancels (request) | H | existing (added today) | — | OK |
| Guest cancels | G | existing receipt push | — | Consider removing the push (actor); keep the inbox row. |

### Messages and reviews

| Event | To | Push | Text | Change |
|---|---|---|---|---|
| New message | G/H | **Dana** (sender's first name) / message text, max 120 characters / **opens the chat** | Backup only: "Rent Your Ride: Dana: "{first 60 chars}..." Reply: {link}" (throttled; three dots, not the … character) | New copy + data + app route. |
| Review reminder | G/H | **How was your trip with Dana?** / "Leave a review for the Escape." / review | — | New push. |
| Review received | G/H | **Amara left you a review** / "See what they said." / review | — | New push. |

### Account, hosting and money

| Event | To | Push | Text | Change |
|---|---|---|---|---|
| Licence approved | G | **Licence approved** / "You can book rides now." (or "Your request was sent to Dana.") | only if a saved request was waiting | New copy + data; "licence". |
| Licence not approved | G | **Licence not approved** / "Upload a clear photo of a valid licence to book." / licence | "Rent Your Ride: We couldn't approve your licence. Upload a clear photo of a valid licence to book." | New copy. |
| Listing approved | H | **Your Escape is live** / "Guests can book it now." / manage ride | — | New copy + data; drop SMS. |
| Listing needs changes | H | **Your Escape needs changes** / "See what to fix." / manage ride | — | New copy + data; drop SMS. |
| Listing unsnoozed | H | existing | — | OK |
| Card added | all | **New card added** / "Visa •••• 4242 was added. Not you? Contact us." / payments | "Rent Your Ride: Visa ending 4242 was added to your account. Not you? Reply HELP or contact us." | Security: keep SMS, new copy + data. |
| Card removed | all | existing | — | OK |
| Backup card charged | G | existing | keep | OK |
| Credit earned | all | existing | — | Drop SMS. |
| Payout on the way | H | existing | — | OK |
| Payout sent back / failed | H | existing | keep | OK |
| Payout setup needed | H | existing | "Rent Your Ride: Finish payout setup to receive $174.00 from Amara's trip. {link}" | Add SMS (money is waiting). |
| Payout requirement due | H | existing | — | OK |
| Breakdown payout held/released | H | existing | — | OK |
| Apple/Google sign-in connected | all | **Apple sign-in connected** / "Not you? Contact us." | — | Add push (security). |
| Phone code | all | — | "Rent Your Ride verification code: 123456" | OK |

## Copy check (Dec 15)

- Every proposed text was checked with sample values: plain characters only, and 71–151 characters, so one part each.
- **Sample trip:** Amara, Dana's Escape, Thu, Dec 3, 10:00 AM to Sat, Dec 5. The extension sample is Thu, Dec 10 to Fri, Dec 11, 2:30 PM. The merge sample is Wed, Apr 14. Weekdays are checked against the 2026 calendar.
- **Money format:** always two decimals, like `moneyLabel` ($174.00, $43.50, $63.80).
- **Pushes:** may use "Dec 3 – 5" with an en dash, as the app and inbox do. **Texts** use "Dec 3-5".
- **Declined or expired requests:** "You weren't charged" in both push and text. Don't promise a released hold: credit cards only get a $1 check.
- **Existing app wording fixed here:**
  - guest "Trip confirmed" for Instant Book: "Dana confirmed your trip" is wrong
  - merge pushes repeat their own title
  - "We combined your trips" doesn't match the app popup's "Your trips are combined"
- **Same terms as the emails and app:** rides, trip, licence, Trip fee (guests), Service fee and You earn (hosts), 8 hours to reply, check-in opens 1 hour before pickup, help with after-trip charges within 48 hours, no-show disputes within 24 hours.

## Other fixes

- **App icon badge:** set the badge to the unread inbox count on each push, and clear it when the inbox is read.
- **Push sound:** keep sound and high priority for trip, money and security events. Send review reminders, credits and listing updates silently.
- **Admin:** add an SMS row per send to Notifications sent, and a "Push" and "Text" column on the member page showing whether each is on and whether a push token exists.
- **Tests:** a unit test that every push has a title, no "Rent Your Ride:" prefix, data with a type, and a body of 110 characters or fewer. A test that every SMS sample is plain-character only and 160 characters or fewer. A test that `bookingPushRoute` returns a route for every push type the API sends.

## Where the fixes go

- **Server only (no app build):** the copy, the data on each push, the actor rules, Instant Book host, timing, SMS logging, throttling and the new events. This can ship to the production API on its own.
- **App (next build after 65 → build 66):**
  - the cold-start tap handling (`getLastNotificationResponseAsync`)
  - a `message` route that opens the conversation
  - routes for the new types (`check_in_open`, `review_reminder`, `review_received`, `licence_*`, `listing_*`, `new_booking`)
  - the badge
- **Website:** the `/t/:code` short link.
