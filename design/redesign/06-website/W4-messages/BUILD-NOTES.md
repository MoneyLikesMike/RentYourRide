# W4 Messages: build notes

Branch: `web-redesign` (worktree `.worktrees/web-redesign`). Deployed to **fedev only** (https://fedev.rentyourride.ca, API on bedev). Nothing from this branch is on production.

Screenshots: `build-png/`, taken on fedev against bedev as `qa-guest@` (Quinn). Desktop ~1440 dark, phone 390 dark.

## What was built

- **Inbox** (`/messages`, `?filter=`, `?archived=1`). Desktop two panes (~380 px list + thread); tablet/phone list, thread as its own page. Filters All · Unread (count) · Hosting (when the person has listings) · My trips. Sections: Needs a reply · Upcoming and now · month buckets. Archived row opens `archived=true`. Unread badge from `GET /v1/conversations/unread-count`.
- **Thread** (`/messages/:conversationId`). Trip card, system lines (`chatSystemLine`), text / photo / location, read receipts, quick replies, host saved replies (`GET /v1/messaging/host-settings`, Manage hidden until W5), composer with media lock, pay-outside tip (`offPlatform`), load earlier via `before`.
- **Options** (⋯): trip details, mute, archive, report, block (disabled until the trip ends). Attach (+): photos (≤5, resized 2048 / JPEG 0.85) and share location.
- **Search** (`/messages/search?q=&type=`). Everything · Photos · Places, debounced, covers archived.
- **Routes.** Legacy `/messages?c=` redirects to `/messages/:id`. Signed out → login → back. W2/W3 “Message host/guest” uses `POST /v1/conversations/booking/:bookingId` then opens `/messages/:id` (`useMessageTrip`).
- **Live updates.** Inbox poll 20 s; open thread 6 s; hidden-tab unread 60 s; optional browser notification (“New message”) while the tab is hidden. No WebSockets.
- **Analytics (GA4, no message text):** `conversation_opened`, `message_sent`, `messages_search`, `conversation_muted`, `conversation_archived`, `conversation_reported`, `user_blocked`.

### App messaging API surface (web now calls all of these)

| Call | Body / query | When |
|---|---|---|
| `GET /v1/conversations` | `?filter=&archived=` | Inbox list / poll |
| `GET /v1/conversations/unread-count` | — | Header/tab badge; hidden-tab poll |
| `GET /v1/conversations/:id` | — | Thread header / poll |
| `POST /v1/conversations/booking/:bookingId` | `{}` | Message host/guest CTAs |
| `GET /v1/conversations/:id/messages` | `?before=&take=` | Thread + earlier pages |
| `POST /v1/conversations/:id/messages` | `{ text }` | Send text |
| `POST /v1/conversations/:id/messages/photo` | multipart `file` | Send photo |
| `POST /v1/conversations/:id/messages/location` | `{ lat, lng, label?, address? }` | Share location |
| `POST /v1/conversations/:id/read` | `{}` | Open thread / new while visible |
| `POST /v1/conversations/:id/mute` | `{ muted }` | Options |
| `POST /v1/conversations/:id/archive` | `{ archived }` | Options |
| `POST /v1/conversations/:id/report` | `{ message }` | Report dialog |
| `POST /v1/conversations/:id/block` | `{}` | After trip ends |
| `GET /v1/messaging/search` | `?q=&type=&take=` | Search panel |
| `GET /v1/messaging/host-settings` | — | Host saved replies in thread |

Web still does **not** call host-settings write APIs (`PUT …/host-settings`, saved-reply CRUD); those belong to W5 automatic messages. Before W4 the web was missing filter/archived, `before`, location, mute/archive/report/block, search, and host-settings GET.

### Inbox grouping, pills, filters

- **Groups** (same as `MessagesScreen.js`): host `pending_host` → **Needs a reply** (with `reply by` from the 8-hour deadline; orange under 1 hour); booked/active statuses → **Upcoming and now**; everything else → month title (`NOVEMBER`, …), newest first.
- **Status pills** (server `statusPill` in `messaging-rules.ts`): `pending_host` / `awaiting_verification` → **Request**; `cancelled` + `reply_timeout` → **Expired**; `cancelled` / `declined` / `no_show` → **Cancelled**; `completed` → **Done**; live / confirmed → **Your trip** (guest) or **Booked** (host).
- **Filter query values** (exact app keys): `all` \| `unread` \| `hosting` \| `my_trips`. UI label “My trips”; SPEC’s `trips` alias is not used.

### Email / SMS / push “new message” links

| Channel | Today | Lands on (after cutover) |
|---|---|---|
| Email `NewMessageFromHost` / `NewMessageFromRenter` | Pinpoint vars are name + vehicle + message text only — **no conversation URL** | `/messages/:conversationId` (add a template URL var) |
| SMS `newMessageFromHost` / `FromGuest` | Body only, **no link** | Same URL in the SMS (or omit if length-bound) |
| Push `newMessageFromHost` / `FromGuest` | `push: {}` — **no `data` / deep link** | App: existing chat route; web: `/messages/:conversationId` |
| Legacy web | `/messages?c=:id` still used in places | Redirects to `/messages/:id` now |

Until cutover, email/SMS/push do not open a specific thread on the website.

## Backend changes

None for this build. Every messaging endpoint the app uses is already on **bedev**.

## Ship at cutover

1. Point new-message email / SMS / push at `/messages/:conversationId` (resolve conversation from the booking in `newMessageFromHost` / `FromGuest`, or pass the conversation id through). Until then only in-app and site CTAs open the right thread.
2. Confirm Pinpoint templates include the new URL variable before flipping production DNS.
3. Browser notification body should use the sender’s first name (“Dana · New message”) once the unread poll can name them; today it says “New message” and opens `/messages`.
4. W5: Manage saved replies / automatic messages UI (`PUT` host-settings + saved-reply CRUD).

## Decisions / gaps

- **Footer** keeps W1 “RentYourRide Ltd.” (board still says Inc.).
- **Why we ask** on the pay-outside tip links to `/contact` until a dedicated help article exists.
- **Search** matches message text (and photo/place types), not counterpart names — searching “Quinn” correctly returns nothing.
- Screenshots are dark-mode fedev captures; light + Dana “Needs a reply” host view were not re-shot in this pass.
- `npm run web:typecheck` passes in the worktree.

## Screenshots

| File | What |
|---|---|
| `build-png/01-inbox-desktop.png` | Quinn inbox, Upcoming and now, filters, open thread |
| `build-png/02-thread-options-desktop.png` | Thread with trip card, system lines, options dialog (Block disabled mid-trip) |
| `build-png/03-search-desktop.png` | Search panel (Everything / Photos / Places) |
| `build-png/04-inbox-phone.png` | Phone inbox at 390 with tab bar |

## W4.1

Fixes on `web-redesign`, redeployed to **fedev only** (Dec 7). No production deploy. No backend changes.

### Changes

1. **Quick replies** match `ChatThreadScreen.js` exactly (guest pending: Looking forward… / Is pickup flexible?; guest else: On my way! / Thanks!; host pending: Thanks for your interest! / Happy to host you.; host else: See you at pickup! / Let me know if you need anything.). Board list removed from `messagesInbox.ts`.
2. **Trip card status line** uses W3-style copy via `tripCardStatusLine` (Pickup [weekday time], Return by…, Extension requested, Returned · inspect…, Ended…, Cancelled/Declined/Expired) — never raw `status` strings.
3. **Trip card photo** falls back to `getListing` → first image when `listingCoverUri` is missing.
4. **Crisp** hidden on `/messages` and `/messages/*` (`ryr-hide-crisp`).
5. **Phone header** messages icon hidden while the tab bar is up (`html.ryr-has-tabbar`); unread badge cap is **99+** in header, tab bar, and inbox rows.
6. **Inbox rows** keep API `carLabel`; car name truncates, dates stay visible (`.msg-row__car` / `.msg-row__dates`).
7. **Search** adds a local **Conversations** group (name / car match on loaded rows) above server message hits; placeholder unchanged.

### Gaps this pass

- No open **Needs a reply** host request on bedev for Dana (no `pending_host` in the inbox).
- Dana has no saved replies in `host-settings` on bedev, so that chip row is empty.
- Photo-send UI not re-shot (location card captured via API as Dana).
- Quinn dark inbox not separate from Dana dark thread (dark covered on Dana thread + phone).

### W4.1 screenshots

| File | What |
|---|---|
| `build-png/w41-01-inbox-quinn-light.png` | Quinn inbox light, 99+ header badge |
| `build-png/w41-02-thread-quinn-light.png` | Guest thread: Pickup Sun 10:00 AM, On my way! / Thanks! |
| `build-png/w41-03-pay-outside-quinn-light.png` | Pay-outside tip on e-transfer draft |
| `build-png/w41-04-thread-dana-read-light.png` | Dana thread: Read receipt, host quick replies |
| `build-png/w41-05-thread-dana-dark.png` | Same thread dark |
| `build-png/w41-06-phone-thread-dana-dark.png` | Phone thread dark |
| `build-png/w41-07-phone-thread-dana-light.png` | Phone thread light |
| `build-png/w41-08-phone-inbox-dana-light.png` | Phone inbox: header messages icon hidden, tab 99+ |
| `build-png/w41-09-location-card-dana-light.png` | Location card in thread |

## W4.2

Fixes on `web-redesign`, redeployed to **fedev only** (Dec 7–8). Nest search fix also shipped to **bedev only**. No production deploy.

### Root cause — message search

`GET /v1/messaging/search` was deployed and authenticated, but **500’d** on bedev: TypeORM `orderBy('m.created_at')` (raw DB name) blew up in `getMany` (`Cannot read properties of undefined (reading 'databaseName')`). The web treated any failure as empty results, so words looked like “No messages match” while local name/car search still worked.

**Fix:** `orderBy('m.createdAt')` + `innerJoin('m.conversation', 'c')` with entity property paths in `messaging.service.ts` (bedev). Web normalizes the nested API hit shape, and shows **“Couldn't search. Try again.”** on error instead of the empty copy.

### UI / layout

1. **Phone thread (< 768):** full-screen chat — no site header/footer/page title; compact header (back, avatar, name, Trip, ⋯); trip card; messages scroll in their pane and open at the newest; composer pinned above the safe area.
2. **Desktop:** two panes fill the viewport height; footer sits below the Messages block. Composer focus and quick/saved reply taps use `preventScroll` / scroll restoration so the page doesn’t jump.
3. **Location / pickup card:** always a surface card (never teal text bubble), readable light/dark; visible underlined **Open in Maps**; Static Maps image when `VITE_GOOGLE_MAPS_API_KEY` allows it.
4. **Phone inbox:** car name flexes and truncates before the pill; ` · ` with spaces; filter chips stay on one row and scroll sideways.
5. **Archived:** empty copy **“No archived conversations”**. Archived row still appears at the bottom when `archivedCount > 0`.
6. **Login `?next=`:** `/login?next=/messages` (and signed-out redirects that set `next`) return to that path after sign-in.

### Bedev test data (bedev only)

| What | Detail |
|---|---|
| Quinn → Dana request | Booking `5db670e5-aeae-4af5-a58c-03e1fa7ddd0b`, conversation `88060207-9879-4e0a-afa3-4cee2ecf92f3`, listing Section 3 QA Ride — status `pending_host` with ~8h `reply_deadline` so Dana’s inbox shows **Needs a reply**. (Stripe 3DS blocked API create; inserted on bedev DB.) |
| Dana saved replies | Host-settings: **Lockbox code**, **Running late is fine**. |
| Archive check | Archived a conversation (row appeared / archived list had 1), unarchived it, then left one Done trip archived so the inbox **Archived** row stays visible for live QA. |

### Backend changes

- `apps/api` messaging search query (property-path `orderBy` / join) — **bedev only**.

### Ship at cutover

Same as W4 / W4.1 (message deep links in email/SMS/push; W5 saved-reply manage UI).

## W4.3

Fixes on `web-redesign`, redeployed to **fedev only** (Dec 8). No production deploy.

### Changes

1. **Desktop panes:** Messages fills the viewport under the site header (`100dvh − 72px`); footer hidden on desktop Messages so the two panes never push page scroll. Composer focus and quick/saved reply taps keep `preventScroll` / scroll restoration.
2. **Location card:** Static Maps `<img onError>` hides the broken image and shows the pin art (`.msg-loc__pin-fallback` + `.has-pin-fallback`). No broken-image icon.
3. **Phone thread:** quick replies and saved replies share one horizontal chip row (`.msg-reply-chips`) that scrolls sideways.
4. **Phone inbox rows:** car · dates uses `{' · '}` with spaces; car flexes/truncates, dates stay fixed width, pill after — e.g. `Section 3 QA R… · Dec 6 – Dec 8`.
5. **Search results:** message hits show `car · dates` under the name (API `carLabel` / `dateRangeLabel`, with inbox fallback), matching WebChatStates.

### Ship at cutover

1. Same as W4 / W4.1 / W4.2 (message deep links in email/SMS/push; W5 saved-reply manage UI).
2. **Google Static Maps:** the browser Maps key used on fedev / `rentyourride.ca` (`VITE_GOOGLE_MAPS_API_KEY`) returns **403** for the Static Maps API (“API key is not authorized to use this service”). Enable **Maps Static API** for that key (or use a key that allows Static Maps + the fedev / production HTTP referrers) before cutover, or location cards will keep using the pin fallback only.
