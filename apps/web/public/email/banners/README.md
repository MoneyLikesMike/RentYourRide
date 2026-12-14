# Email banners

Banner images for the branded Pinpoint emails (return notices and the Terms update). Each email has a banner slot at the top of the card. With no banner it shows the text headline instead.

**No image files are committed yet.** Add them here when the artwork is ready, then turn banners on (see "Turning banners on").

## Files

Served at `{web origin}/email/banners/<slug>.png` (for example `https://www.rentyourride.ca/email/banners/ends-in-2-hours.png`). Use these exact names:

| File | Email | Template | Banner reads (also the image `alt`) |
| --- | --- | --- | --- |
| `ends-in-2-hours.png` | Guest, 2 hours before the return time | `YourTripEndsIn2HoursGuest` | Your trip ends in 2 hours |
| `ends-in-30-minutes.png` | Guest, 30 minutes before the return time | `YourTripEndsIn30MinutesGuest` | Your trip ends in 30 minutes |
| `return-time-passed.png` | Guest, return time and grace period have passed | `YourReturnTimeHasPassedGuest` | Your return time has passed |
| `over-two-hours-late.png` | Guest, more than 2 hours late | `YoureOverTwoHoursLateGuest` | You're over 2 hours late |
| `guest-not-returned-host.png` | Host, guest hasn't returned the ride | `YourGuestHasntReturnedYourRideHost` | Your guest hasn't returned your ride |
| `terms-update.png` | Everyone, Terms of Service update | `TermsUpdateNotice` | Terms of Service update |

## Size

- **1280 px wide** (2x of the 640 px card, so it stays sharp on phones). The email shows it at 640 px, full width of the card, no side padding.
- **About 450 px tall** is recommended (1280 x 450, roughly 2.85:1). That matches the strip it replaces: the old sky and clouds image was 634 x 223 (about 2.85:1), and the bottom car illustration is 908 x 226 (4:1). Anything from 1280 x 400 to 1280 x 520 works; keep all six the same height so the emails line up.
- PNG, under 300 KB each if you can (use an optimiser). Opaque background is safest: email clients on dark mode don't recolour images, so don't rely on transparency.
- The headline text is part of the image, so keep it large and readable at 640 px wide, and keep important text away from the edges. The email also shows "Hi {first name}," and the message under the banner.

## Turning banners on

Banners are off by default. The API only sends the banner URL when its environment has `EMAIL_BANNERS=1`; until then every email shows the text headline. Upload the images (deploy the website) first, then set the flag. If an image is missing, the email shows a broken image, so check each URL loads before switching the flag on.

The URL is built from the website origin (`PUBLIC_WEB_ORIGIN`, or `WEB_BASE_URL`), never from the API's `PUBLIC_BASE_URL`.
