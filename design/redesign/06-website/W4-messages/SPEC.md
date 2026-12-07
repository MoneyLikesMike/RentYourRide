# W4 · Messages (website)

Branch `web-redesign`, fedev only, same rules as W1–W3.

**Product rules come from the app.**
- There is no written app SPEC for messages. The source of truth is the app's code (Section 5, signed off Dec 3):
  - `screens/MessagesScreen.js`, `screens/MessageSearchScreen.js`, `screens/ChatThreadScreen.js`;
  - `components/messaging/ChatOptionsSheet.js`, `context/MessagingContext.js`;
  - `utils/chatCapabilities.js`, `utils/chatSystemLine.js`;
  - `services/messagingApi.js`.
- The website calls the same endpoints with the same bodies (`PARITY.md` section D lists them). No new endpoints are expected. If one is missing, list it under "Backend changes" in BUILD-NOTES and stop to ask.
- Section 5 decisions that apply here:
  - Conversations stay tied to bookings. No "ask before booking".
  - Block is only allowed after the trip ends.
  - Archived means trips older than 3 months, plus anything the person archived.
  - Search covers archived conversations.

**Boards and sources:**
- **Desktop (`reference-html/`):**
  - **WebInbox:** the inbox and an open thread side by side. It replaces the part-1 board WebMessages.
  - **WebChatStates:** conversation options, add a photo or location, the pay-outside tip, search, report a problem, hosts' saved replies.
- **Phones (< 768):** the app PNGs in `design/redesign/05-account/reference-png/`:
  - 05a inbox;
  - 05b search;
  - 05c thread;
  - 05d pay-outside tip;
  - 05e attach;
  - 05f options.

  The menus and dialogs from WebChatStates open as bottom sheets on phones.
- **Footer:** the WebInbox board's footer says "Rent Your Ride Inc." Keep the W1 footer ("RentYourRide Ltd.").

Use the W1–W3 components (`Dialog`, `Drawer`/sheet, `Chip`, `TextField`, `StateScreen`, the lightbox from W2/W3). Don't make new versions of them.

## 0. URLs

| Page | URL |
|---|---|
| Inbox | `/messages` (filters in the query: `?filter=unread\|hosting\|trips`, `?archived=1`) |
| Thread | `/messages/:conversationId` |
| Search | `/messages/search?q=&type=everything\|photos\|places` |

- Keep whatever thread URL the old web and the emails use working (for example `/messages?c=…`). Redirect it to `/messages/:conversationId`.
- Find the "new message" links in the API's email, SMS and push code, list them in BUILD-NOTES, and make each one land on the right thread.
- Signed out → log in → back to the same URL.
- **Every "Message host / guest / Dana" button** on the site (W2 result screens, W3 trip pages, host trip pages) calls `POST /v1/conversations/booking/:bookingId`, then opens `/messages/:id`. Replace the W3 stop-gap that opened the old messages page.

## 1. Inbox

Board WebInbox (left column); app 05a.
- **Layout:**
  - Desktop (≥ 1024): two panes. The list is on the left (about 380 px) and the open thread on the right. With no thread open, the right pane shows a quiet empty state ("Pick a conversation").
  - Tablet (768–1023): the list, and a thread opens as its own page.
  - Phone: the app layout. The tab bar shows on the inbox and is hidden in a thread.
- **Header:** "Messages", one subline, and the search field "Search people, cars or words". Focusing the search field opens section 4.
- **Filter chips:** All · Unread (with count) · Hosting · My trips. Send `filter` exactly as the app does. Hide Hosting / My trips for someone with only one role, if the app does.
- **Sections:**
  - **Needs a reply:** host requests waiting on this person, with "reply by [time]" from the 8-hour rule (orange under 1 hour).
  - **Upcoming and now:** trips that are booked or active.
  - **Months** (e.g. "November"): everything else, newest first.
  - Group and order exactly as `MessagesScreen.js` does, from the same list fields.
- **Row:**
  - Avatar (initial or photo) and name.
  - Time: "2:12 PM", "Yesterday", "Mon", "Nov 26".
  - Car short name · dates, and the status pill (Request / Your trip / Booked / Done / Cancelled), with the same mapping as the app.
  - Last message, starting "You: …" when it's yours.
  - Unread count.
  - The selected row is highlighted. Unread rows are bold.
- **Archived row** at the bottom: "Archived · 14 · Trips older than 3 months". It opens the archived list (`archived=true`) with a back link.
- **Unread badge:** the messages icon in the header and the Messages tab on phones show `GET /v1/conversations/unread-count`.
- **Empty states:**
  - No conversations: "Messages with hosts and guests show up here", with Find a ride.
  - A filter with no results: "Nothing here", with Show all.

## 2. Thread

Board WebInbox (right pane); app 05c.
- **Header:** person (avatar, name, Host or Guest, ★ rating, "replies in about 10 min" when the app shows it), and a **⋯** button for options (section 3).
- **Pinned trip card:** ride photo, name, dates, status pill and the next step ("pickup Sat 10:00 AM"). Clicking it opens the W3 trip page for this person's role.
- **Messages:**
  - Oldest at the top, newest at the bottom. Open scrolled to the newest.
  - **Load earlier messages** pages back with `before`. The old web had no paging.
  - Date separators: Today / Yesterday / "Sun, Nov 29".
- **Kinds of row:**
  - Text bubbles: mine on the right in teal, theirs on the left.
  - **Trip events** as centred chips, from `chatSystemLine` ("Booking request sent · Dec 12 – 14", "Dana accepted your request", "Check-in opens tomorrow at 8:00 AM").
  - **Photos:** a grid when there are several. Click to open the lightbox.
  - **Location / pickup spot card:** a small map, the label and address, and **Open in Maps**. The old web showed these as plain text.
- **Read receipts:** "Read" under my last message once `counterpartLastReadAt` is after it. Re-check it on every poll; the old web read it once.
- **Mark read:** call `POST …/read` when the thread opens, and again when new messages arrive while the tab is visible.
- **Quick replies** (while the trip is upcoming or active): chips above the composer, using the app's list ("I'm on my way", "Running 10 min late", "Where exactly is the car?", "Thanks!"). Clicking one fills the box; it doesn't send.
- **Hosts' saved replies** (WebChatStates): a row of saved replies from `GET /v1/messaging/host-settings`. Clicking one drops it into the box.
  - **Manage** links to the automatic messages page in W5. Until W5 is built, hide Manage.
- **Composer:**
  - The box says "Message [Name]". It grows up to about 6 lines.
  - Enter sends; Shift+Enter adds a new line. On phones, Return adds a new line and the send button sends.
  - The **+** button opens the add menu (section 3).
  - Sending shows the bubble right away, then confirms it. A failed send shows "Not sent · Retry".
- **Media lock:** photos and location are off while the trip is `pending_host`, `declined` or `cancelled` (`chatCapabilities`, the same rule the server enforces). The + button is disabled with a one-line reason, as in the app.
- **Blocked or closed conversation:** a banner replaces the composer, with the app's wording.

## 3. Options, attachments, safety

Board WebChatStates. Desktop uses popover menus and dialogs; phones use bottom sheets.
- **Conversation options (⋯):**
  - **Trip details:** the W3 trip page.
  - **Mute** / Unmute: `POST …/mute {muted}`.
  - **Archive** / Unarchive: `POST …/archive {archived}`. "Moves it out of your list. New messages bring it back."
  - **Report a problem:** the dialog below.
  - **Block [Name]:** only after the trip ends. Before that, the row is disabled with "Only after your trip ends". Confirm in a dialog ("You won't be able to book each other again"), then `POST …/block`.
  - Footer line: "[Name] isn't told if you mute or archive."
- **Report a problem:**
  - A radio list: Rude or unsafe messages · Asked to pay outside Rent Your Ride · Spam or scam · Something else.
  - An optional note.
  - "Only Rent Your Ride sees this. [Name] isn't told who reported it."
  - **Send report** → `POST …/report {message}`. Send the reason and the note in `message`, in the same format the app uses.
  - Then a toast: "Report sent".
- **Add a photo or share a location (+):**
  - **Take a photo** (phones only): `<input type="file" accept="image/*" capture="environment">`.
  - **Choose photos:** up to 5 at a time. Resize in the browser to a 2048 px long edge, JPEG at 0.85. Send each one with `POST …/messages/photo`, showing a thumbnail with progress.
  - **Share where I am:** the browser's location prompt, then `POST …/messages/location` with the same body as the app. If location is denied, say so in one line.
  - Footer: "Your browser asks before sharing your location."
- **Pay-outside tip (05d):**
  - While the person types, test the draft with the same pattern as the app (`OFF_PLATFORM_RE` in `ChatThreadScreen.js`). Copy it into a shared web util. When it matches, show the tip above the composer: "Keep payments in Rent Your Ride. Trips paid outside the app or website aren't covered, and we can't help if something goes wrong." with a **Why we ask** link to the help article.
  - Show it the same way on a received message the server flagged `off_platform`, as the app does.
  - The tip never stops the message from sending.

## 4. Search

Board WebChatStates; app 05b.
- A full panel on desktop (it replaces the list while searching; Escape or ✕ goes back). A full page on phones.
- Tabs: **Everything · Photos · Places**. `GET /v1/messaging/search?q=&type=&take=`, debounced (300 ms), at least 2 characters.
- Results line: "4 messages in 3 conversations".
- Each result: person, time, car · dates, an "archived" tag when it applies, and the message with the search term highlighted. Photos show as thumbnails, Places as the place line.
- Clicking a result opens the thread scrolled to that message, briefly highlighted. Load around it if it isn't in the newest page.
- "Search covers every conversation, including archived ones."
- No results: "No messages match "[q]"".

## 5. Live updates

Polling, the same as the app. There are no WebSockets or SSE in the API.
- **Inbox:** poll the list every 20 s while the page is visible, and when the tab regains focus.
- **Open thread:** poll every 6 s while visible. Fetch new messages and `counterpartLastReadAt`.
- **Hidden tab:** poll unread-count every 60 s.
- **Browser notifications:** keep the old web's behaviour (only if the person allowed it, only while the tab is hidden), with the sender's name and "New message". Never show message text in the notification.
- Use the old web's `api/messaging.ts` where it's right, and extend it to the app's full set (archived, filter, before, location, mute, archive, report, block, search, host settings).

## 6. Analytics

GA4, never message content: `conversation_opened`, `message_sent` (type: text / photo / location; quick_reply or saved_reply true / false), `messages_search` (type, result count), `conversation_muted`, `conversation_archived`, `conversation_reported`, `user_blocked`.

## Done when

- [ ] The inbox, thread and every WebChatStates state match the boards at 1440, and the app PNGs at 390, in light and dark.
- [ ] Keyboard and screen-reader basics work:
  - [ ] The list is navigable.
  - [ ] Menus and dialogs trap focus and close with Escape.
  - [ ] New messages are announced in a polite live region.
  - [ ] Photos have labels.
- [ ] On fedev against bedev, with the QA guest (Quinn) and QA host (Dana) in two browsers:
  - [ ] Each filter and section shows the right conversations. "Needs a reply" shows the deadline.
  - [ ] Archived opens, and a new message brings a conversation back.
  - [ ] Text, up to 5 photos, and location all send. Photo and location are blocked while `pending_host`.
  - [ ] "Read" appears within one poll after the other person opens the thread.
  - [ ] Quick replies and the host's saved replies drop into the box.
  - [ ] The pay-outside tip shows when typing "e-transfer".
  - [ ] Mute, archive, report and block work. Block is disabled before the trip ends.
  - [ ] Search finds a word in an archived conversation and jumps to it.
  - [ ] Load earlier pages back through a long thread.
  - [ ] Every "Message …" button on W2/W3 pages opens the right thread.
  - [ ] Every email, SMS and push "new message" link opens the right thread.
- [ ] `npm run web:typecheck` passes.
- [ ] `W4-messages/BUILD-NOTES.md` (in the main checkout) has screenshots in `build-png/` and lists "Backend changes" (if any) and "Ship at cutover" items.
