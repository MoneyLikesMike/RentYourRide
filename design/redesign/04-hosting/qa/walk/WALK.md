# Section 4 walk (steps 6, 8–12)

Date: 2 Dec 2026. Host phone: iPhone 18 Pro Max. API: bedev. Commit `3fc5779` plus the follow-up that keeps the save on the same draft.

The phone-verification gate is still up on a cold launch (`onboardingCompletedAt` is empty). The wizard was opened with the dev link, then the taps were Maestro taps. The verification code on that gate was not submitted.

## 6. Photos — PASS

Reopened the walk draft. Six guided photos, one extra, and the 0:02 video were on the step, with the hint “Tap a photo to make it the cover, replace it or remove it.”

Saving the step twice left 8 photos on bedev (no second copy). Making the extra the cover, removing the other extra, and replacing the front photo then saved as 7 photos: the extra has `cover: true`, the six guided slots kept their order, and the preview lists the cover first.

The stored video address was a local file, so a second upload was rejected. That address was cleared. The video clip is not on the draft after this walk.

## 8. Describe — PASS, with the text corrected

Continue saved `draftStep` 4. The feature keys saved were the six old keys (navigation, remoteStart, backUpCamera, bluetooth, heatedSeats, allWheelDrive). The keyboard left the description field focused, so the instruction sentences were typed into the description. Those three fields were then set to:

- description: “A quiet SUV, great in winter, easy to park.”
- check-in: “Spot 12. Keys are in the lockbox.”
- check-out: “Leave it locked in the same spot.”

Preview has no instruction keys and does not contain those sentences. Public `GET /v1/listings/:id` was 404 while unpublished. After a short publish it returned 200 with no instruction text, and the draft was unpublished again.

## 9. Back and dark — PARTIAL

Back from describe returned to the photo step with the replaced front, the remaining extra, and all six guided photos. The details and VIN screens were not under that step, because the wizard had been opened on the photo step, so the next back left the wizard.

Dark mode screenshots: photo step (photos still there), details, and the VIN scene. Light appearance was restored.

## 10. Old published listing — PARTIAL

The old Edit your ride hub opened for the Section 3 QA ride. The description editor did not open from the details row, so the description was not changed. Hours, notice, and turnover were not edited.

## Fixes after the walk — PASS

Commit `4aa2e65`, with `a27672b` so the video save builds.

1. Keyboard. On Describe it, with the keyboard open, tapping Check-in instructions moved the caret into that field. Typing landed in the check-in box, and the field sat above the keyboard. The keyboard bar has Next and Done. Next from the description also moves into check-in. The typed check was not saved.
2. Video. The 2-second clip is on the walk draft as an `https` upload under `/v1/uploads/`, `muted: true`. A range request returned `206` and `video/mp4`. A patch with a `file://` address was rejected (`400`, “Upload the video before saving it.”).
3. Resume. Reopening step 1 showed licence plate WALK531, and Continue was enabled. Describe it restored the description, the six features, and both instruction fields.
4. Old Edit your ride → Details. The route still opens `TellUsAboutYourRideScreen1` (unchanged since `31db51c^` except the new hosting screens added beside it). A failed first load no longer sticks, and an existing listing shows the description editor even when the vehicle row is still empty.

## 11. Booking checks — PASS

A new verified guest (licence, phone, email, and a Stripe test card on their customer) was used. The login is only in `apps/api/.env.local`.

- (a) Request-only listing, `instantBooking: true` on the request → `201 pending_host`. Cancelled.
- (b) Turnover 120. Trip ending Dec 14 at 10:00. Pickup at 11:00 → `409` (overlaps, including the time between trips). Pickup at 12:00 → `201 pending_host`. Both cancelled.
- (c) Hours 18:00–02:00. Pickup 23:30 → `201 pending_host`. Pickup 03:00 → `409` (outside the ride’s hours). Cancelled.
- The throwaway listing was unpublished. The Section 3 QA ride hours were not changed.

## 13. Price and smart pricing — PASS, rules updated

Commits `1722250`, `fa8f745`, `b74d911`, and `cc6a118`. `b74d911` is the rule change. Tests: 155 pass.

There is no rate provider and this draft has no comparable rides, so the chart is hidden. The price step says we don't have enough nearby prices yet, and smart pricing starts from the host's price and adjusts for weekends and holidays. No sample $72 / $69 / $66.

The daily refresh was run again for the walk draft. Bedev: base is the host's $40 with no percent taken off. Wednesday 2 Dec is 40, Friday 4 Dec is 43, Christmas Day is 45. All sit inside never below 32 and never above 50. Weekly is 10% and monthly is 25%. 60 days, 2 Dec 2026 through 30 Jan 2027. Suggest returns basis host, no bars, rate 40.

The price step shows Never below and Never above side by side ($32 and $50), and the weekly and monthly rows with 10% and 25% in pills. How it works shows this week as $40 on Monday–Thursday and $43 on Friday–Sunday, with the amount on each bar. Light and dark screenshots were overwritten: `13-price-*-top.png`, `13-price-*-bottom.png`, `14-smart-*-top.png`, `14-smart-*-bottom.png`. The price step fits on one screen, so its top and bottom shots are the same frame.

## 14. Steps 5–7 — PASS, guest picker UI not walked

Commit `a24530a`, plus the price-step fix `e6a5715`. Bedev was deployed before the walk.

Extras saved on the walk draft: delivery on, $35, 25 km; prepaid fuel on, $80; unlimited kilometres on, $150; prepaid cleaning on, $55. The old kilometre fee and the check-in text were still there.

Hours saved: set hours, pickup and return 9:00 AM–9:00 PM, 30 min notice, 2 hours between trips, shortest 1 day, longest 30 days. By day, Right away, and 30 min were opened on the way there. The calendar blocked Dec 27 with a tap and that day was cleared afterward. Dec 13 was blocked by a missed tap and cleared too.

Instant book was turned on. Bedev stored the terms stamp, version 2026-11-30. Turning it off cleared the stamp.

A same-day turnover was created, then cancelled. The day sheet showed Sun, Dec 20, 10:00 AM return, 2 hours between trips, 12:00 PM pickup. The first clock on that sheet was an hour fast because the phone ignored the Winnipeg zone; the clock fix is `0ae6b3e` and the saved sheet shots show 10:00 AM and 12:00 PM.

Bedev booking checks, then cancelled: a return at 10:00 AM, a pickup at 11:00 AM refused, a pickup at 12:00 PM allowed, an 8:00 AM pickup refused as outside the hours. The listing was unpublished again. The guest date picker itself was not opened on the guest phone.

Screenshots: `15-extras-*`, `16-hours-*`, `17-calendar-*`, `18-turnover-*`, `19-booking-mode-*`. No `20-guest-picker-*`.

## 15. Guest picker — partial

Commit `39a9711`. The walk draft was published for this check. A trip from Dec 18 at 10:00 AM to Dec 20 at 10:00 AM was created, then cancelled. Hours were put back to 9:00 AM–9:00 PM with 30 minutes' notice, and the draft was unpublished.

On the test guest's phone:
- Dec 20: the pickup list starts at 12:00 PM. Scrolling did not reveal an earlier time. `20-guest-picker-dec20-light.png`.
- Dec 22, an open day: the list starts at 9:00 AM. `20-guest-picker-hours-light.png`. The closing time was not captured. A swipe left the app before the bottom of the list.
- At 7:36 AM the 30-minute notice falls before the ride opens, so 9:00 AM is the first time.
- Open 24 hours and Right away: the list is in 15-minute steps. With the phone at 7:41 AM Eastern, the first Winnipeg time offered is 6:45 AM. The wheel was resting on 8:00 AM, with 7:15 AM through 8:15 AM on screen. `20-guest-picker-rightaway-light.png` and `20-guest-picker-rightaway-dark.png`.
- A listing with no hours or notice was not opened in that pass. The Section 3 QA ride was not changed.

## 16. Picker times and calendar retake

Commit `7251a61`. Picking a date sets the time to the first allowed slot, and a time that no longer fits moves to the nearest allowed one. The return time stays inside the return hours. When the phone is not in the ride's zone, the time wheel and checkout say the times are in that city's time.

The Section 3 QA ride, opened by the test guest, still uses today's whole-day list. The return box shows 10:30 PM and the wheel moves through the afternoon in 30-minute steps. `20-guest-picker-old-listing-light.png`. Its hours were not changed.

Calendar shots after `39a9711`: `17-calendar-light-top.png`, `17-calendar-light-bottom.png`, `17-calendar-dark-top.png`, `17-calendar-dark-bottom.png`, `18-turnover-light.png`, `18-turnover-dark.png`. Coming up lists the two trips separately, with the return at 10:00 AM and the pickup at 12:00 PM. The day sheet is the timeline. The two trips were cancelled and the draft was unpublished.

## 19. Payout handoff and the new hosts

Commit `ad03fec`. A requirement the form cannot collect, including `individual.verification.proof_of_liveness`, is a Stripe row. 13d shows "Continue with Stripe", which opens an account link and sends the host back through `https://bedev.rentyourride.ca/v1/payouts/return`. ID photos, proof of address and the SIN stay on our form.

The walk-draft host, checked on bedev after that deploy: the row is "A quick identity check", kind `stripe`, an update link is present, and payouts are paused. The liveness check was not completed. The hub copy for that state is "Finish payout setup · Payouts are paused until this is done." The screen was not opened on the phone.

A new individual host was created through the API (credentials in `apps/api/.env.local`) and submitted with the 13a–13b test values. Stripe: Custom, transfers active, no card payments, MCC 7512, URL `https://rentyourride.ca`, title Owner, terms accepted, bank ending 6789. `currently_due` is empty. `payouts_enabled` is false while `pending_verification` lists the ID document, an extra document and the liveness check, and `disabled_reason` is `requirements.pending_verification`. The ID upload was not finished on 13d.

A second new host was created as a business. The person is Owner, 100% owner, director and executive. Stripe still lists 13 representative fields as currently due. They are in BUILD-NOTES. `relationship.representative` is false.

No `21`–`24` screenshots. The phone walk was not run.

## 20. Phone walk after the representative fix — partial

Commits `a9cf38d` (the host is the representative) and `8a384b4` (BUILD-NOTES). Bedev is on that API. A fresh host with no Stripe account signed in on the iPhone 18 Pro Max.

a. Individual. 13a was filled with date of birth `1901-01-01`, street `address_full_match`, Winnipeg, MB, postal `R3C0A1` and a phone. 13b used transit `11000`, institution `000`, account `000123456789`, confirmed, CAD, and the Stripe agreement. Save landed on 13c, bank ending 6789. Nothing was currently due. Payouts stayed off until the test identity number `000000000` was sent (13a does not collect it). After that, `payouts_enabled` is true and the listings hub has no payout banner. Shots: `21-payouts-individual-light.png`, `21-payouts-individual-light-2.png`, `21-payouts-individual-dark.png`, `21-payouts-individual-dark-2.png`, `21-payouts-individual-filled-light.png`, `22-bank-light.png`, `22-bank-filled-light.png`, `23-payouts-done-light.png`, `23-payouts-done-dark.png`, `21-hub-after-payouts-light.png`.

b. Not cleared. Setting the test mismatch `111111111`, then `address_no_match` / `address_line1_no_match`, then `file_identity_document_failure`, left `individual.verification.document` in `pending_verification`. It never moved to `currently_due`, so 13d did not show the front/back ID row and the test document was not uploaded. At one point `currently_due` was only `individual.verification.proof_of_liveness`, then that also went back to pending. Payouts stayed enabled.

c. Not run on the phone. The business proof is the API account in BUILD-NOTES: nothing currently due, payouts off while verification is pending.

d. Not opened. Signing the existing walk host back in failed because the email field kept a stray quote, so the form rejected it. The liveness check was not started.

e. Not run.

## 21. Design fixes and the remaining walk

Design commit `0d316d7`. Inside the listing flow, 13a and 13b use the step header ("Step 8 of 8 · Get paid"). Opened from payouts they use the plain header. Date of birth is a wheel and is sent as a date. Names sit side by side, province is a picker beside city, locked fields show a lock, and 13b has the cheque diagram. 13c uses the bank, coins and check art, a close button, and "Preview your listing" only in the listing flow.

The no-SIN Custom account, checked five minutes after creation, had nothing due and `payouts_enabled` true. Stripe did not ask for `individual.id_number`. Recorded in BUILD-NOTES.

13d dev preview (`dev-payout-more`) shows the ID front/back row, proof of address, the SIN field, and "A quick identity check". Shots: `24-stripe-more-preview-light.png`, `24-stripe-more-preview-dark.png`. Uploading a test image through the documents API for front and back returned 201, and Stripe stored both sides.

The existing walk host signed in after the email field was cleared. The hub banner reads "Finish payout setup · Payouts are paused until this is done." (`21-hub-banner-light.png`). 13d shows "A quick identity check" with Continue with Stripe (`24-stripe-more-light.png`, `24-stripe-more-dark.png`). That opened Stripe's test account page (`24-stripe-page-light.png`). Returning opened the app and landed back on 13d (`24-stripe-more-back-light.png`). The identity check was not finished.

The business phone path and "I'll do this later" were not walked.

## 22. 13d design pass

Commit `c9540c3`. `dev-payout-more` shows one card: photo of your ID with Front and Back tiles, proof of address, a masked Social Insurance Number field with "Sent straight to Stripe. Rent Your Ride never stores it.", and "A quick identity check" with Continue with Stripe. Each row has a Needed pill. Under the card: "Your $160.50 is safe and waiting. It's sent as soon as Stripe confirms you." and "Due by Dec 15 · after that, payouts pause until it's done." The preview date is midnight UTC, so the phone shows the evening before. Shots overwritten: `24-stripe-more-preview-light.png`, `24-stripe-more-preview-dark.png`.

Draft cards now use the title-cased year, make and model (`e616900`). That name was not re-shot on the hub.

## 23. 13d fixes and the host screens

Fix commit `2f7e002`. The SIN sentence is only under the field. In light mode the requirements card uses the standard card shadow and a hairline. The due date is the calendar day in the phone's time zone. `devReplyMinutes` is ignored unless `ALLOW_DEV_SHORTCUTS=1`. That flag is set in the bedev deploy script. `2f7e002` (which includes the reply-deadline commit `c9ec547`) was deployed to bedev.

Host screens commit `f1b88b6` is also on bedev: Your rides, the request with the reply countdown and earnings, accept and decline, the extension, the guest review, preview with Publish, You're live, and Manage a ride. Trips host rows, Profile, and the matching pushes open those screens. The old hub, request, review, and edit screens stay registered. Ending a trip in development is `POST /v1/bookings/:id/dev-finish`, and it 404s unless `ALLOW_DEV_SHORTCUTS=1`.

## 24. Publish, requests, extension, review, snooze, expiry

Phone walk on the iPhone 18 Pro Max, bedev, after `f1b88b6`. The app also had `fa8ae62` (preview from the payout screen) and `6f019d9` (Your rides clears the tab bar). Those two are client-only.

The walk draft was published from Preview your listing. You're live names the Honda Accord. The illustration on that screen is the shared art, which still reads 2017 Ford Escape. The guest listing title is still "My vehicle"; Your rides and Manage a ride use the year, make and model. Photos on the preview are the placeholder images already on the draft.

Shots: `25-your-rides-light.png`, `25-your-rides-dark.png`, `26-request-light.png`, `26-request-dark.png`, `27-accepted-light.png`, `27-accepted-dark.png`, `28-decline-sheet-light.png`, `28-decline-light.png`, `28-decline-dark.png`, `29-extension-light.png`, `29-extension-dark.png`, `29-extension-approved-light.png`, `29-extension-approved-dark.png`, `30-review-light.png`, `30-review-dark.png`, `30-review-sent-light.png`, `30-review-sent-dark.png`, `31-preview-light.png`, `31-preview-dark.png`, `32-live-light.png`, `32-live-dark.png`, `33-manage-light.png`, `33-manage-snoozed-light.png`, `33-manage-snoozed-dark.png`.

One request showed Reply in 7 h 59 min and You earn $30.00 ($40 minus the 25% fee). Decline used "The ride needs repairs". The mobile booking does not include the reason. Accept confirmed the other trip and showed the earnings chip. The guest message on the extension was "Could I keep it one more day?"; the host screen showed Dec 15 now and Dec 16 if approved, $30 earned and a $44 hold. Approve showed +$30.00. End this trip completed the booking, then the host reviewed the guest (On time, Would host again, five stars) and landed on Thanks for your review.

Snooze from Manage a ride hid the ride and the button became List it again. Listing it again brought back Listed. The snoozed screen does not show the until date; that date is on the Your rides card. Your rides was shot after listing it again, so the Accord card reads Listed. List another ride sits above the tab bar.

The one-minute request was cancelled by the five-minute job. Its status is cancelled and the cancel reason is `reply_timeout`.

The three walk bookings were already declined, completed, or cancelled, so a later cancel returned "Cannot cancel". The walk listing was unpublished after that. The Section 3 QA ride was not changed, and the identity check was not finished.

## 25. Design pass on the 4-7 screens

Phone walk on the iPhone 18 Pro Max, bedev, after `9446651`, `50405ca`, and `cb9c73b`. The API deploy is the first of those commits. Shots 25–33 were overwritten in light and dark, full length.

Sedan was the create default (`vehicleType` falls back to `SEDAN` when the details step has not saved a type). The walk listing's decoded `vehicleData.style` is "2dr Coupe", so preview, manage, and the specs line now say Coupe. The about text still says "A quiet SUV" because that sentence was typed on the describe step. The stored title "My vehicle" was replaced with "2003 Honda Accord". A blank title or "My vehicle" uses the title-cased year, make and model on the listing, search cards, trips, and the hub. A host-entered title, including "Section 3 QA Ride" and "Walk hours check", is left as written.

The celebration scenes use the booking. Trip confirmed shows DEC 16–17, "Walk's card has been charged. Pickup is on Wednesday, Dec 16 at 10:00 AM.", and chips "Dec 16 – 17 blocked" and "You earn $175.00". Request declined shows DEC 12–13. Extension approved shows DEC 18 with "Dec 18 blocked" and "+$30.00". You're live shows Honda Accord, $40/day, Winnipeg.

The request screen shows the reply ring ("Reply in 7 h 59 min"), the line under it, Walk Guest with a 5.0 rating from the earlier host review, Licence verified, Phone, and Email, the guest message, pickup and return with day, date and time, delivery both ways, "Your calendar is free", the prepaid fuel row, and the receipt ($40 × 2 days, −$20.00 fee, fuel, delivery, You earn $175.00). There is no "What hosts say" line because that earlier review has a rating and no public text. Decline used "The ride needs repairs". The extension screen shows Thu Dec 17 6 PM and Fri Dec 18 6 PM, "Dec 18 is free", $40 × 1 day, −$10.00, You earn $30.00, and a $44.00 hold. The private note label is "Private note (only Walk sees this)".

Preview adds Extras (prepaid fuel $80, prepaid cleaning $55, unlimited kilometres $150, delivery $35) and Pickup hours ("9 AM – 9 PM · 30 min notice"), each with Edit. Manage has the cover, back and share, the Listed/Snoozed switch, three stat tiles, Preview, the grouped rows, and Remove this listing in red. Snooze until next week reads "Hidden from search until Dec 10." Your rides shows Listed on the QA ride and the Accord, and Draft with the mint car tile, progress bar, and Continue on Walk hours check. The other test drafts were removed. Removed rows stay out of Your rides.

The one-minute request was cancelled by the five-minute job. Its status is cancelled and the cancel reason is `reply_timeout`. The walk listing was unpublished after that. The Section 3 QA ride was not changed, and the identity check was not finished.

## 18. Payouts — API is on bedev, the form walk did not start

The answer-28 proof account was checked again. `currently_due`, `eventually_due`, `past_due` and `pending_verification` are empty, `disabled_reason` is none, and `payouts_enabled` is true. Recorded in BUILD-NOTES.

Bedev is serving the payout API (`GET /v1/health` ok). The Stripe test webhook `https://bedev.rentyourride.ca/v1/webhooks/stripe` is enabled for `account.updated`. A connected-account update was delivered: bedev logged `Stripe event account.updated`.

The walk-draft host already has a connected account, so the app will not show 13a or 13b. Stripe lists `individual.verification.proof_of_liveness` as currently due and past due, `disabled_reason` is `requirements.past_due`, and payouts are off. That row is mapped as proof of address. A second Custom account was not created. The business-account check and the Express hosted-link check were not opened. No `21`–`24` screenshots.

## 17. Payouts — not walked

Answer 27 was checked in Stripe test mode before the screens were built. Stripe listed `business_profile.url` and `individual.relationship.title` as currently due, so 13a–13d were not built and this walk did not start. The recorded fields are in `design/redesign/04-hosting/BUILD-NOTES.md`. No `21-payouts-*` through `24-stripe-more-*` shots.

## 12. Reduce Motion — NOT RUN

`xcrun simctl ui` can set appearance, contrast, and type size. It has no Reduce Motion switch, so the Device Hub toggle was not flipped. The VIN screenshot is the finished card, which is the frame the scene holds when motion is reduced.
