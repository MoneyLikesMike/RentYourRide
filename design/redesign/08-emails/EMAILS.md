# Rent Your Ride — transactional emails (design + copy)

Design: claude.ai canvas “Rent Your Ride — Redesign Concepts”, section “EMAIL AUDIT + CLEANED-UP EMAILS (Dec 14)”.
Sample values: Amara = guest first name, Dana = host first name, 2017 Ford Escape = vehicle, RYR-[####] = trip code, dates/times/amounts/card last 4/address = real booking data. Never hard-code the sample values.
Titles: `titles/<Id>.png` (transparent, 1200 px wide @2x, show at 600 px) — the email title as an image because email apps can’t load Carter One. Alt text = the plain title.

## The shared template (every email)

Keep today’s MailerLite look, cleaned up. Reference renders: `reference/*.png`.

- Page background #F4F6F8. Email card 600 px wide, background #E2F2F2 (mint), 14 px corners.
- Header: the logo and clouds exactly as today’s templates do it (logo `D3VvGF…png`, clouds `jxPqUG…png`). Crop it so the header is about 150 px tall — the logo plus the first row of clouds, not the tall cloud stack.
- Title: `titles/<Id>.png` centred, 600 px wide.
- Body: 36 px side padding, 18 px between blocks. Text is Nunito / Helvetica fallback, 16/1.6, colour #3E5F66, centred.
- Card (white, 16 px corners, 16×20 padding): an optional header row with the vehicle cover photo (92×66, 12 px corners), the vehicle name (800 17 px #17252A) and the trip code (13 px #6B8186). Under it, rows of label left (600 14 px #6B8186) and value right (800 14 px #17252A).
- Price box (white): a “PRICE DETAILS” label (800 13 px #2B7A78, caps), then rows, then a bold total row with a 2 px mint line above it.
  - **Guests see “Trip fee”. Hosts see “Service fee” as a minus line and “You earn” as the total.** Never “Rent Your Ride fee”.
- Callout: mint (#F3FBFB, border #BFE3E1) for info, or orange (#FFF1E6, border #F7C9A6, text #7A3410) for warnings.
- Main button: one per email. Teal #3AAFA9 pill, 15×34 padding, white 800 16 px, centred. An optional second link sits under it (800 14 px #2B7A78).
  - Accept / Decline is two pills side by side: teal, plus white with a #C9E3E2 border.
  - Build buttons as bulletproof table/VML buttons so they work in Outlook.
- Policy line: under a 1.5 px #F5B86C line, 13 px #6B8186, centred.
- Then the car-on-road picture (`dNrYTr…png`, 560 px).
- Footer:
  - small logo (96 px);
  - “Rent Your Ride · 800-136 Market Ave, Winnipeg, Manitoba R3B 3N2, Canada”;
  - “You’re getting this because you have a Rent Your Ride account.”;
  - the real App Store badge (36 px tall; no Google Play badge, there is no Android app), linking to the store listing in `apps/web/src/constants/appStore.ts`;
  - links: Help centre · Contact support · Notification settings.
- **No Unsubscribe link and no MailerLite tracking links (`clicks.mlsend.com`) anywhere.** Every link is a real `{{WEB_BASE_URL}}` link that opens the app if it’s installed.
- Host images on our own domain: `apps/web/public/email/` → `https://www.rentyourride.ca/email/...`. Copy the logo, clouds, road and badge images there, so the emails no longer depend on storage.mlcdn.com.

The 5 return-reminder / late-notice emails and the Terms update email are rebuilt in the section “Return reminders & Terms” below. Replace the Dec 14 versions with these: same template names and triggers, new layout and copy. Drop the old {{#if Banner.Url}} banner slot and its 6 slugs; these emails use the title images like every other email.

## Booking

### BookingRequestSent — FIXED
- Template: `YouSentAReservationRequest` · Trigger: `bookingCreated (guest)` · To: guest
- Subject: You Sent A Booking Request
- Preheader: Dana has 24 hours to reply.
- Title image: `titles/BookingRequestSent.png` (alt: Your Booking Request Was Sent)
- Body, in order:
  - **Text:** Hi Amara, your request is with Dana. This isn’t a confirmed booking yet — you’ll hear back within 24 hours.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg
  - **Price box:** Price details · $58.00 × 2 days · $116.00 · Unlimited kms · $15.00 · Trip fee · $13.10 · Total · $144.10
  - **Callout:** We’ve checked your card. You’re only charged if Dana accepts. If they don’t, any hold is released.
  - **Button:** View your request · Message Dana
  - **Policy line (above the road picture):** Need to cancel? Read our cancellation policy first — fees may apply.

### BookingRequestHost — FIXED
- Template: `BookingRequest` · Trigger: `bookingCreated (host)` · To: host
- Subject: You Have A Booking Request 😊
- Preheader: Amara wants your Escape Dec 9 – 10. Reply within 24 hours.
- Title image: `titles/BookingRequestHost.png` (alt: Someone Would Like To Book Your Ride!)
- Body, in order:
  - **Text:** Hi Dana, Amara would like to book your ride. Reply within 24 hours or the request expires.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg · Guest · Amara · 4.9 ★ · 6 trips
  - **Price box:** Price details · $58.00 × 2 days · $116.00 · Unlimited kms · $15.00 · Service fee · −$19.65 · You earn · $111.35
  - **Button:** Accept · Decline
  - **Text:** Questions first? Message Amara
  - **Policy line (above the road picture):** If you accept and later cancel, penalties may apply. Read our cancellation policy.

### BookingConfirmedGuest — FIXED
- Template: `BookingRequestConfirmedGuest` · Trigger: `bookingApproved (guest; also instant book)` · To: guest
- Subject: Dana Confirmed Your Booking ✅
- Preheader: You’re all set for Dec 9. Here’s your receipt.
- Title image: `titles/BookingConfirmedGuest.png` (alt: You’re Booked!)
- Body, in order:
  - **Text:** Hi Amara, Dana accepted your request. You’re all set!
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg · Host · Dana · 4.8 ★
  - **Price box:** Price details · $58.00 × 2 days · $116.00 · Unlimited kms · $15.00 · Trip fee · $13.10 · Charged to Visa •••• 4242 · $144.10
  - **Card:** 1 · Message Dana to plan the pick-up. · 2 · Bring your driver’s licence. · 3 · Check in with photos in the app when you pick up the ride.
  - **Button:** View your trip · Message Dana
  - **Policy line (above the road picture):** Need to cancel? Read our cancellation policy first — fees may apply.

### BookingConfirmedHost — CLEANED UP
- Template: `ConfirmedBookingRequestHost` · Trigger: `bookingApproved (host)` · To: host
- Subject: You Confirmed Amara’s Booking ✅
- Preheader: Dec 9 – 10 is booked. You’ll earn $111.35.
- Title image: `titles/BookingConfirmedHost.png` (alt: You Confirmed A Booking)
- Body, in order:
  - **Text:** Hi Dana, you accepted Amara’s request. The dates are blocked on your calendar.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg · Guest · Amara
  - **Price box:** Price details · $58.00 × 2 days · $116.00 · Unlimited kms · $15.00 · Service fee · −$19.65 · You earn · $111.35
  - **Button:** View the trip · Message Amara
  - **Policy line (above the road picture):** If you cancel now, penalties may apply. Read our cancellation policy.

### BookingDeniedGuest — FIXED
- Template: `YourBookingRequestWasDenied` · Trigger: `bookingDenied (guest)` · To: guest
- Subject: Your Booking Request Wasn’t Accepted
- Preheader: You weren’t charged. Let’s find you another ride.
- Title image: `titles/BookingDeniedGuest.png` (alt: Let’s Find You Another Ride)
- Body, in order:
  - **Text:** Hi Amara, Dana couldn’t take your request for Dec 9 – 10. You weren’t charged, and any hold on your card is released.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM
  - **Button:** Find another ride

### BookingDeniedHost — CLEANED UP
- Template: `YouDeniedABookingRequest` · Trigger: `bookingDenied (host)` · To: host
- Subject: You Declined A Booking Request
- Preheader: We let Amara know.
- Title image: `titles/BookingDeniedHost.png` (alt: You Declined A Request)
- Body, in order:
  - **Text:** Hi Dana, you declined Amara’s request for Dec 9 – 10. We’ve let them know.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM
  - **Callout:** Tip: keep your calendar up to date so you only get requests you can take.
  - **Button:** Update your calendar

### BookingExpiredGuest — NEW EMAIL
- Template: `NEW BookingRequestExpiredGuest` · Trigger: `bookingRequestExpired (guest)` · To: guest
- Subject: Your Booking Request Expired
- Preheader: Dana didn’t reply in time. You weren’t charged.
- Title image: `titles/BookingExpiredGuest.png` (alt: Your Request Expired)
- Body, in order:
  - **Text:** Hi Amara, Dana didn’t reply within 24 hours, so your request expired. You weren’t charged, and any hold on your card is released.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM
  - **Button:** Find another ride

### BookingExpiredHost — NEW EMAIL
- Template: `NEW BookingRequestExpiredHost` · Trigger: `bookingRequestExpired (host)` · To: host
- Subject: A Booking Request Expired
- Preheader: You didn’t reply to Amara in time.
- Title image: `titles/BookingExpiredHost.png` (alt: A Request Expired)
- Body, in order:
  - **Text:** Hi Dana, Amara’s request for Dec 9 – 10 expired because it wasn’t answered within 24 hours.
  - **Callout:** Replying quickly helps your ride show up higher in search. Turn on Instant Book to skip requests.
  - **Button:** Turn on Instant Book

### CancelledByGuestGuest — NEW EMAIL
- Template: `NEW YouCancelledYourTripGuest` · Trigger: `guestTripCancelled (guest)` · To: guest
- Subject: Your Trip Was Cancelled
- Preheader: Your refund of $144.10 is on its way.
- Title image: `titles/CancelledByGuestGuest.png` (alt: Your Trip Was Cancelled)
- Body, in order:
  - **Text:** Hi Amara, you cancelled your trip with Dana. Here’s your refund.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM
  - **Price box:** Price details · Paid · $144.10 · Cancellation fee · $0.00 · Refund to Visa •••• 4242 · $144.10
  - **Text:** Refunds usually show up in 5–10 business days.
  - **Button:** Find another ride
  - **Policy line (above the road picture):** See how refunds work in our cancellation policy.

### CancelledByHostGuest — NEW EMAIL
- Template: `NEW HostCancelledYourTripGuest` · Trigger: `bookingCancelledByHost (guest)` · To: guest
- Subject: Dana Cancelled Your Trip
- Preheader: You’ll get a full refund. Let’s find you another ride.
- Title image: `titles/CancelledByHostGuest.png` (alt: Your Host Cancelled)
- Body, in order:
  - **Text:** Hi Amara, we’re sorry — Dana had to cancel your trip. You’ll get a full refund.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM
  - **Price box:** Price details · Paid · $144.10 · Full refund to Visa •••• 4242 · $144.10
  - **Button:** Find another ride · Contact support

### CancelledHost — NEW EMAIL
- Template: `NEW GuestCancelledTripHost` · Trigger: `guest cancels → host` · To: host
- Subject: Amara Cancelled Their Trip
- Preheader: Dec 9 – 10 is open again.
- Title image: `titles/CancelledHost.png` (alt: A Trip Was Cancelled)
- Body, in order:
  - **Text:** Hi Dana, Amara cancelled their trip in your Escape. Your calendar is open again for those dates.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Your payout · $0.00 (cancelled more than 24 h ahead)
  - **Button:** View your calendar

## Trip

### TripStartsSoonGuest — FIXED
- Template: `YourTripIsBeginningSoonGuest` · Trigger: `tripBeginningSoon (guest)` · To: guest
- Subject: Your Trip With Dana Starts Tomorrow 👀
- Preheader: Pick-up Wed, Dec 9 at 10:00 AM.
- Title image: `titles/TripStartsSoonGuest.png` (alt: Your Trip Is Starting Soon)
- Body, in order:
  - **Text:** Hi Amara, your trip with Dana starts tomorrow. Here’s what to have ready.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg
  - **Card:** 1 · Confirm the pick-up details with Dana. · 2 · Bring your driver’s licence. · 3 · Check in with photos before you drive away.
  - **Button:** Get directions · Message Dana
  - **Policy line (above the road picture):** Read our guest guidelines · cancellation policy

### TripStartsSoonHost — CLEANED UP
- Template: `TripBeginningSoonHost` · Trigger: `tripBeginningSoon (host)` · To: host
- Subject: Your Trip With Amara Starts Tomorrow 👀
- Preheader: Pick-up Wed, Dec 9 at 10:00 AM.
- Title image: `titles/TripStartsSoonHost.png` (alt: Your Trip Is Starting Soon)
- Body, in order:
  - **Text:** Hi Dana, Amara picks up your Escape tomorrow.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Pick-up · Wed, Dec 9 · 10:00 AM · Return · Thu, Dec 10 · 2:30 PM · Where · 123 Example St, Winnipeg · Guest · Amara
  - **Card:** 1 · Confirm the pick-up details with Amara. · 2 · Clean the ride and top up the fuel. · 3 · Check in with photos at hand-over.
  - **Button:** Message Amara
  - **Policy line (above the road picture):** Read our host guidelines

### CheckedInGuest — FIXED
- Template: `YoureCheckedInGuest` · Trigger: `bookingCheckedIn (guest)` · To: guest
- Subject: You’re Checked In 😀
- Preheader: Enjoy the drive. Return by Thu, Dec 10 at 2:30 PM.
- Title image: `titles/CheckedInGuest.png` (alt: You’re Checked In)
- Body, in order:
  - **Text:** Hi Amara, you’re checked in to Dana’s Escape. Enjoy the drive!
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Return by · Thu, Dec 10 · 2:30 PM · Return spot · Same as pick-up
  - **Callout:** Need more time? Extend in the app before 2:30 PM — it’s the normal daily price, with no late fee.
  - **Button:** Open your trip · Message Dana

### CheckedInHost — FIXED
- Template: `GuestHasCheckedInUsingYourRide` · Trigger: `bookingCheckedIn (host)` · To: host
- Subject: Amara Has Checked In 👍
- Preheader: Your Escape is on the road until Thu, Dec 10, 2:30 PM.
- Title image: `titles/CheckedInHost.png` (alt: Your Guest Has Checked In)
- Body, in order:
  - **Text:** Hi Dana, Amara checked in and is on the road with your Escape.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Due back · Thu, Dec 10 · 2:30 PM · Check-in photos · 12 photos
  - **Button:** See check-in photos · Message Amara

### TripEndingSoonGuest — FIXED
- Template: `YourTripIsEndingSoonGuest` · Trigger: `tripEndingSoon (guest)` · To: guest
- Subject: Your Trip Ends Tomorrow 👀
- Preheader: Return by Thu, Dec 10 at 2:30 PM.
- Title image: `titles/TripEndingSoonGuest.png` (alt: Your Trip Is Ending Soon)
- Body, in order:
  - **Text:** Hi Amara, your trip ends tomorrow at 2:30 PM.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Return by · Thu, Dec 10 · 2:30 PM · Return spot · Same as pick-up
  - **Callout:** Need more time? Extend in the app before your return time. Extending after it adds a $20.00 late extension fee.
  - **Button:** Extend your trip · Message Dana
  - **Policy line (above the road picture):** Read our guest guidelines

### TripEndingSoonHost — CLEANED UP
- Template: `YourTripIsEndingSoonHost` · Trigger: `tripEndingSoon (host)` · To: host
- Subject: Amara’s Trip Ends Tomorrow 👀
- Preheader: Your Escape is due back Thu, Dec 10 at 2:30 PM.
- Title image: `titles/TripEndingSoonHost.png` (alt: Your Trip Is Ending Soon)
- Body, in order:
  - **Text:** Hi Dana, Amara’s trip ends tomorrow at 2:30 PM. Send them any return details.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Due back · Thu, Dec 10 · 2:30 PM · Guest · Amara
  - **Button:** Message Amara
  - **Policy line (above the road picture):** Read our host guidelines

### CheckedOutGuest — FIXED
- Template: `YoureCheckedOutGuest` · Trigger: `bookingCheckedOut (guest)` · To: guest
- Subject: Thanks For Riding With Dana 👋
- Preheader: Your trip is over. How did it go?
- Title image: `titles/CheckedOutGuest.png` (alt: You’re Checked Out)
- Body, in order:
  - **Text:** Hi Amara, thanks for returning the Escape. Your trip is complete.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Returned · Thu, Dec 10 · 2:21 PM · Total paid · $144.10
  - **Text:** Reviews keep Rent Your Ride a trusted community. It only takes a moment.
  - **Button:** Review Dana

### CheckedOutHost — FIXED
- Template: `GuestCheckedOutOfYourRide` · Trigger: `bookingCheckedOut (host)` · To: host
- Subject: Amara Has Checked Out
- Preheader: Your Escape is back. Review your guest.
- Title image: `titles/CheckedOutHost.png` (alt: Your Ride Is Back)
- Body, in order:
  - **Text:** Hi Dana, Amara returned your Escape and checked out.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Returned · Thu, Dec 10 · 2:21 PM · Your payout · $111.35 · scheduled
  - **Callout:** Something wrong? You have 24 hours to add after-trip charges like fuel, cleaning or a late return fee.
  - **Button:** Review Amara · Add after-trip charges

### AfterTripCharges — NEW EMAIL
- Template: `NEW AfterTripChargesGuest` · Trigger: `afterTripCharges, declined=false (replaces plain-text email)` · To: guest
- Subject: After-Trip Charges From Dana
- Preheader: Dana added $79.00 after your trip.
- Title image: `titles/AfterTripCharges.png` (alt: After-Trip Charges)
- Body, in order:
  - **Text:** Hi Amara, Dana added charges after your trip. Here’s what they’re for.
  - **Price box:** Price details · Late return (1 h 40 min late · half day) · $29.00 · 10% trip fee · $2.90 · Inconvenience fee · $20.00 · Fuel refill · $27.10 · Charged to Visa •••• 4242 · $79.00
  - **Text:** Think something’s wrong? Contact us within 7 days.
  - **Button:** See the details · Contact support
  - **Policy line (above the road picture):** See Terms §8.7 and §8.10 for how after-trip charges work.

### CardDeclined — NEW EMAIL
- Template: `NEW UpdateYourCardGuest` · Trigger: `afterTripCharges, declined=true (replaces plain-text email)` · To: guest
- Subject: Action Needed: Update Your Card
- Preheader: We couldn’t charge $79.00. We’ll try again in 24 hours.
- Title image: `titles/CardDeclined.png` (alt: Please Update Your Card)
- Body, in order:
  - **Text:** Hi Amara, we couldn’t charge your Visa •••• 4242 for $79.00 in after-trip charges.
  - **Callout:** We’ll try again in 24 hours. Add or update a card now so it goes through.
  - **Button:** Update your card

## Return reminders & Terms

### RemindEnds2h — FIXED
- Template: `YourTripEndsIn2HoursGuest` · Trigger: `tripReturnNotice reminder2h` · To: guest
- Subject: Your Trip Ends In 2 Hours ⏰
- Preheader: Return by 2:30 PM, or extend in the app.
- Title image: `titles/RemindEnds2h.png` (alt: Your Trip Ends In 2 Hours)
- Body, in order:
  - **Text:** Hi Amara, your trip in Dana’s 2017 Ford Escape ends today at 2:30 PM. Please return it to the same spot you picked it up.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Return by · Thu, Dec 10 · 2:30 PM · Return spot · Same as pick-up
  - **Callout:** Need more time? Extend in the app before 2:30 PM. It’s the normal daily price, with no late fee.
  - **Button:** Extend your trip · Get directions
  - **Policy line (above the road picture):** There’s a 30-minute grace period after your return time. See Terms §8.5.

### RemindEnds30m — FIXED
- Template: `YourTripEndsIn30MinutesGuest` · Trigger: `tripReturnNotice reminder30m` · To: guest
- Subject: Your Trip Ends In 30 Minutes ⏰
- Preheader: Extend before 2:30 PM to avoid late fees.
- Title image: `titles/RemindEnds30m.png` (alt: Your Trip Ends In 30 Minutes)
- Body, in order:
  - **Text:** Hi Amara, your trip in Dana’s 2017 Ford Escape ends at 2:30 PM — in 30 minutes.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Return by · Thu, Dec 10 · 2:30 PM · Return spot · Same as pick-up
  - **Callout:** Need more time? Extend before 2:30 PM to avoid late fees. After 3:00 PM, extending adds a $20.00 late extension fee.
  - **Button:** Extend your trip · Message Dana
  - **Policy line (above the road picture):** There’s a 30-minute grace period after your return time. See Terms §8.5.

### LateGuest — FIXED
- Template: `YourReturnTimeHasPassedGuest` · Trigger: `tripReturnNotice lateGuest` · To: guest
- Subject: Your Return Time Has Passed ⚠️
- Preheader: Return the Escape now, or extend your trip.
- Title image: `titles/LateGuest.png` (alt: Your Return Time Has Passed)
- Body, in order:
  - **Text:** Hi Amara, your trip ended at 2:30 PM and the 30-minute grace period is over. Please return the ride now, or extend your trip.
  - **Callout:** You’re now late. Late fees may apply.
  - **Card:** Extend now · Normal price from 2:30 PM + $20.00 late extension fee + $2.00 processing · Return late · Dana can add a late return fee: half a day (30 min – 2 h late) or a full day (2 h or more), plus a $20.00 inconvenience fee and fees
  - **Text:** You’re never charged a late return fee and a late extension fee for the same hours.
  - **Button:** Extend your trip · Message Dana
  - **Policy line (above the road picture):** See Terms §8.7 and §8.8 for late returns and late extensions.

### LateHost — FIXED
- Template: `YourGuestHasntReturnedYourRideHost` · Trigger: `tripReturnNotice (host)` · To: host
- Subject: Your Guest Hasn’t Returned Your Ride ⚠️
- Preheader: Amara was due back at 2:30 PM. We’ve let them know.
- Title image: `titles/LateHost.png` (alt: Your Guest Hasn’t Returned Your Ride)
- Body, in order:
  - **Text:** Hi Dana, Amara’s trip in your 2017 Ford Escape ended at 2:30 PM and the 30-minute grace period is over. We’ve sent Amara a late notice.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Guest · Amara · Was due back · Thu, Dec 10 · 2:30 PM
  - **Callout:** When you close the trip, a late return fee is filled in for you — half a day if 30 min to 2 h late, a full day after that, plus the $20.00 inconvenience fee. It’s only charged if you send it. If Amara extends instead, you get the $20.00 late extension fee.
  - **Button:** Message Amara · View the trip
  - **Text:** Can’t reach your guest? Contact support.
  - **Policy line (above the road picture):** See Terms §8.10 for after-trip charges.

### LateFollowUp — FIXED
- Template: `YoureOverTwoHoursLateGuest` · Trigger: `tripReturnNotice followUpGuest` · To: guest
- Subject: You’re Over 2 Hours Late ⚠️
- Preheader: A full day now applies. Return the ride or extend.
- Title image: `titles/LateFollowUp.png` (alt: You’re Over 2 Hours Late)
- Body, in order:
  - **Text:** Hi Amara, your trip in Dana’s 2017 Ford Escape ended at 2:30 PM. You’re now over 2 hours late.
  - **Callout:** A full day now applies: Dana can charge $58.00 plus fees. Return the ride now, or extend your trip so the extra time is booked.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Was due back · Thu, Dec 10 · 2:30 PM
  - **Button:** Extend your trip · Message Dana
  - **Policy line (above the road picture):** See Terms §8.7 for late return fees.

### TermsUpdate — FIXED
- Template: `TermsUpdateNotice` · Trigger: `Terms notice script (everyone)` · To: guest
- Subject: We’ve Updated Our Terms Of Service
- Preheader: What’s new, and when it starts.
- Title image: `titles/TermsUpdate.png` (alt: We’ve Updated Our Terms)
- Body, in order:
  - **Text:** Hi Amara, we’ve updated our Terms of Service. Here’s what’s new:
  - **Card:** 1 · Return reminders before your return time, and a notice if a trip runs late. · 2 · A late extension fee when a trip is extended after the return time — always shown before you confirm. · 3 · Booking the same ride again while you still have it now extends your trip. · 4 · Hosts can add a late return fee after a trip. · 5 · Apple Pay and Google Pay are supported.
  - **Callout:** These changes apply to bookings made on or after [effective date]. Earlier bookings keep the terms they were booked under.
  - **Button:** Read the Terms

## Extensions

### ExtRequestSent — FIXED
- Template: `YouRequestedATripExtension` · Trigger: `extensionCreated (guest)` · To: guest
- Subject: You Sent A Trip Extension Request
- Preheader: Dana has until your return time to reply.
- Title image: `titles/ExtRequestSent.png` (alt: Your Extension Request Was Sent)
- Body, in order:
  - **Text:** Hi Amara, your request to keep the Escape longer is with Dana. It isn’t confirmed yet.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Current return · Thu, Dec 10 · 2:30 PM · New return · Fri, Dec 11 · 2:30 PM
  - **Price box:** Price details · $58.00 × 1 day · $58.00 · Trip fee · $5.80 · Total · $63.80
  - **Callout:** Until Dana accepts, your return time stays Thu, Dec 10 at 2:30 PM. You’re only charged if they accept.
  - **Button:** View your trip

### ExtRequestHost — FIXED
- Template: `TripExtensionRequestHost` · Trigger: `extensionCreated (host)` · To: host
- Subject: Amara Wants To Extend Their Trip 😊
- Preheader: One more day: until Fri, Dec 11 at 2:30 PM.
- Title image: `titles/ExtRequestHost.png` (alt: Someone Would Like To Extend)
- Body, in order:
  - **Text:** Hi Dana, Amara would like to keep your Escape longer. Let them know if it works.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Current return · Thu, Dec 10 · 2:30 PM · New return · Fri, Dec 11 · 2:30 PM
  - **Price box:** Price details · $58.00 × 1 day · $58.00 · Service fee · −$8.70 · You earn · $49.30
  - **Button:** Accept · Decline

### ExtApprovedGuest — FIXED
- Template: `YourTripExtensionIsConfirmedGuest` · Trigger: `extensionApproved (guest)` · To: guest
- Subject: Dana Confirmed Your Extension ✅
- Preheader: Your new return time is Fri, Dec 11 at 2:30 PM.
- Title image: `titles/ExtApprovedGuest.png` (alt: Your Trip Is Extended)
- Body, in order:
  - **Text:** Hi Amara, Dana accepted. Enjoy the extra time!
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Current return · Thu, Dec 10 · 2:30 PM · New return · Fri, Dec 11 · 2:30 PM
  - **Price box:** Price details · $58.00 × 1 day · $58.00 · Trip fee · $5.80 · Charged to Visa •••• 4242 · $63.80
  - **Button:** View your trip

### ExtApprovedHost — CLEANED UP
- Template: `YouConfirmedATripExtension` · Trigger: `extensionApproved (host)` · To: host
- Subject: You Confirmed A Trip Extension ✅
- Preheader: Amara now returns Fri, Dec 11 at 2:30 PM.
- Title image: `titles/ExtApprovedHost.png` (alt: You Confirmed An Extension)
- Body, in order:
  - **Text:** Hi Dana, you accepted Amara’s extension. Your calendar is updated.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Current return · Thu, Dec 10 · 2:30 PM · New return · Fri, Dec 11 · 2:30 PM
  - **Price box:** Price details · $58.00 × 1 day · $58.00 · Service fee · −$8.70 · You earn · $49.30
  - **Button:** View the trip

### Instant Book auto-extend (ExtApprovedGuest, ExtApprovedHost)
- Same two templates. On an Instant Book ride nobody confirms the extension, so the copy changes through variables: guest subject `Your Trip Is Extended ✅`, line `Hi Amara, your trip is extended. Enjoy the extra time!`; host subject `Amara Extended Their Trip ✅`, line `Amara extended their trip. Your calendar is updated.` A host-approved extension keeps "Dana Confirmed Your Extension ✅".

### TripsCombinedGuest — NEW EMAIL
- Template: `TripsCombinedGuest` · Trigger: `AdminMergeExtensionService.merge (guest)` · To: guest
- Subject: We Combined Your Trips ✅
- Preheader: Your trip now ends Sat, Dec 12 at 2:30 PM.
- Title image: `titles/TripsCombinedGuest.png` (alt: We Combined Your Trips). **A placeholder copy of ExtApprovedGuest is in `apps/web/public/email/titles/` until the real title picture is made.**
- Body, in order:
  - **Text:** Hi Amara, we combined your two trips on the 2017 Ford Escape into one. Your trip now ends Sat, Dec 12 at 2:30 PM.
  - **Card:** Pick-up · Wed, Dec 9 · 10:00 AM · New return · Sat, Dec 12 · 2:30 PM · Extra charge · $63.80 (or None)
  - **Callout:** Extra charge: $63.80 for the gap, charged to Visa •••• 4242. (or: No extra charge.)
  - **Button:** View your trip

### TripsCombinedHost — NEW EMAIL
- Template: `TripsCombinedHost` · Trigger: `AdminMergeExtensionService.merge (host)` · To: host
- Subject: Amara’s Two Trips Are Now One
- Preheader: The trip now ends Sat, Dec 12 at 2:30 PM.
- Title image: `titles/TripsCombinedHost.png` (alt: Two Trips Are Now One). **Placeholder copy of ExtApprovedHost until the real picture is made.**
- Body, in order:
  - **Text:** Hi Dana, Amara’s two trips on your 2017 Ford Escape are now one. Your calendar stays blocked through the new return.
  - **Card:** Pick-up · Wed, Dec 9 · 10:00 AM · New return · Sat, Dec 12 · 2:30 PM · You earn · $43.50 more (or No change)
  - **Button:** View the trip

### ExtDeniedGuest — FIXED
- Template: `YourTripExtensionRequestWasDenied` · Trigger: `extensionDenied (guest)` · To: guest
- Subject: Your Extension Request Wasn’t Accepted
- Preheader: Please return the Escape by Thu, Dec 10 at 2:30 PM.
- Title image: `titles/ExtDeniedGuest.png` (alt: Your Extension Wasn’t Accepted)
- Body, in order:
  - **Text:** Hi Amara, Dana can’t extend your trip this time. You weren’t charged.
  - **Callout:** Please return the Escape by your original time: Thu, Dec 10 at 2:30 PM. Late fees may apply after the 30-minute grace period.
  - **Button:** Get directions · Find another ride

### ExtDeniedHost — CLEANED UP
- Template: `YouHaveDeniedATripExtenison` · Trigger: `extensionDenied (host)` · To: host
- Subject: You Declined A Trip Extension
- Preheader: Amara still returns Thu, Dec 10 at 2:30 PM.
- Title image: `titles/ExtDeniedHost.png` (alt: You Declined An Extension)
- Body, in order:
  - **Text:** Hi Dana, you declined Amara’s extension. Their return time stays Thu, Dec 10 at 2:30 PM. We’ve let them know.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Current return · Thu, Dec 10 · 2:30 PM
  - **Button:** Message Amara

## Reviews & messages

### WriteReviewGuest — FIXED
- Template: `WriteAReviewGuest` · Trigger: `reviewReminder (guest)` · To: guest
- Subject: How Was Your Trip With Dana? ⭐
- Preheader: Leave a review — it takes a minute.
- Title image: `titles/WriteReviewGuest.png` (alt: Leave A Review!)
- Body, in order:
  - **Text:** Hi Amara, how was your trip in Dana’s Escape? Reviews keep Rent Your Ride a trusted community.
  - **Card:** 2017 Ford Escape · Trip RYR-[####]
  - **Button:** Review Dana

### WriteReviewHost — FIXED
- Template: `WriteAReviewForGuestName` · Trigger: `reviewReminder (host)` · To: host
- Subject: How Was Amara As A Guest? ⭐
- Preheader: Leave a review — it takes a minute.
- Title image: `titles/WriteReviewHost.png` (alt: Leave A Review!)
- Body, in order:
  - **Text:** Hi Dana, how was Amara as a guest? Your review helps other hosts.
  - **Card:** Amara · Trip in your 2017 Ford Escape · Dec 9 – 10
  - **Button:** Review Amara

### ReviewReceivedHost — CLEANED UP
- Template: `GuestNameWroteAReview` · Trigger: `reviewByGuest` · To: host
- Subject: Amara Left You A Review ⭐
- Preheader: 5 stars for your Escape.
- Title image: `titles/ReviewReceivedHost.png` (alt: You Got A Review)
- Body, in order:
  - **Text:** Hi Dana, Amara reviewed their trip in your Escape.
  - **Card:** ★ · ★ · ★ · ★ · ★ · “Super clean and easy pick-up. Dana was really helpful!” · — Amara
  - **Button:** Reply to the review

### ReviewReceivedGuest — CLEANED UP
- Template: `HostWroteYouAReview` · Trigger: `reviewByHost` · To: guest
- Subject: Dana Left You A Review ⭐
- Preheader: 5 stars for your trip.
- Title image: `titles/ReviewReceivedGuest.png` (alt: You Got A Review)
- Body, in order:
  - **Text:** Hi Amara, Dana reviewed your trip.
  - **Card:** ★ · ★ · ★ · ★ · ★ · “Great guest — returned the car on time and spotless.” · — Dana
  - **Button:** Review Dana

### NewMessage — FIXED
- Template: `NewMessageFromHost + NewMessageFromGuest` · Trigger: `newMessageFromHost / newMessageFromGuest` · To: guest
- Subject: New Message From Dana
- Preheader: “The keys are in the lockbox, code…”
- Title image: `titles/NewMessage.png` (alt: You Have A New Message)
- Body, in order:
  - **Text:** Hi Amara, Dana sent you a message about your trip.
  - **Card:** D · Dana · Hi Amara! The keys are in the lockbox by the side door. I’ll send the code the morning of your trip.
  - **Button:** Reply

## Account

### VerifyEmail — FIXED
- Template: `VerifyEmail` · Trigger: `verifyEmail + confirmEmailChange` · To: guest
- Subject: Verify Your Email 📩
- Preheader: Your code is 482 913.
- Title image: `titles/VerifyEmail.png` (alt: Please Verify Your Email)
- Body, in order:
  - **Text:** Hi Amara, enter this code in the app to verify your email. It expires in 15 minutes.
  - **Card:** 482913
  - **Button:** Or tap here to verify
  - **Text:** Didn’t sign up? You can ignore this email.

### Welcome — CLEANED UP
- Template: `Welcome` · Trigger: `emailVerifiedWelcome` · To: guest
- Subject: Welcome To Rent Your Ride, Amara!
- Preheader: Book a local ride in minutes, or earn by sharing yours.
- Title image: `titles/Welcome.png` (alt: Welcome To Rent Your Ride!)
- Body, in order:
  - **Text:** Hi Amara, your email is verified. Here’s how to get going.
  - **Card:** 1 · Add your driver’s licence so you can book. · 2 · Add a card, Apple Pay or Google Pay. · 3 · Find a ride near you — or list your own and start earning.
  - **Button:** Find a ride · List your ride

### PasswordReset — FIXED
- Template: `PasswordRecovery` · Trigger: `passwordRecovery` · To: guest
- Subject: Reset Your Password
- Preheader: This link expires in 1 hour.
- Title image: `titles/PasswordReset.png` (alt: Reset Your Password)
- Body, in order:
  - **Text:** Hi Amara, tap below to choose a new password. The link expires in 1 hour.
  - **Button:** Reset password
  - **Text:** Didn’t ask for this? You can ignore this email — your password won’t change.

### SecurityChanged — NEW EMAIL
- Template: `NEW PasswordChanged + EmailChanged + PhoneChanged` · Trigger: `passwordChanged / emailChangedNotice / phoneChanged (replace plain text)` · To: guest
- Subject: Your Password Was Changed
- Preheader: If this wasn’t you, reset it now.
- Title image: `titles/SecurityChanged.png` (alt: Your Password Was Changed)
- Note: Same design for “Your email was changed” and “Your phone number was changed” — these go out as plain text today.
- Body, in order:
  - **Text:** Hi Amara, the password on your account was just changed.
  - **Card:** When · Mon, Dec 14 · 11:52 AM · Device · iPhone · Winnipeg, MB
  - **Callout:** Wasn’t you? Reset your password right away and contact support.
  - **Button:** Reset password · Contact support

### NewPaymentMethod — CLEANED UP
- Template: `AccountActivityNewPaymentMethod` · Trigger: `newPaymentMethod` · To: guest
- Subject: Account Activity: New Payment Method
- Preheader: Visa •••• 4242 was added to your account.
- Title image: `titles/NewPaymentMethod.png` (alt: Did You Add A Card?)
- Body, in order:
  - **Text:** Hi Amara, a new payment method was added to your account. If this was you, there’s nothing to do.
  - **Card:** Card · Visa •••• 4242 · When · Mon, Dec 14 · 11:52 AM
  - **Text:** Wasn’t you? Remove it and contact support.

### FallbackCardCharged — NEW EMAIL
- Template: `NEW BackupCardCharged` · Trigger: `paymentFallbackUsed` · To: guest
- Subject: We Charged Your Backup Card
- Preheader: Your Visa was declined, so we used Mastercard •••• 5454.
- Title image: `titles/FallbackCardCharged.png` (alt: We Used Your Backup Card)
- Body, in order:
  - **Text:** Hi Amara, your Visa •••• 4242 was declined, so we charged your Mastercard •••• 5454 for your trip.
  - **Card:** 2017 Ford Escape · Trip RYR-[####] · Amount · $144.10 · Charged to · Mastercard •••• 5454
  - **Button:** Manage payment methods

### LicenceApproved — CLEANED UP
- Template: `LicenseApproved` · Trigger: `licenseApproved` · To: guest
- Subject: We Approved Your Licence! ✅
- Preheader: You can book rides now.
- Title image: `titles/LicenceApproved.png` (alt: Your Licence Is Approved!)
- Body, in order:
  - **Text:** Hi Amara, your driver’s licence is verified. You’re ready to book.
  - **Button:** Find a ride

### LicenceDenied — FIXED
- Template: `LicenseDenied` · Trigger: `licenseDenied` · To: guest
- Subject: We Couldn’t Verify Your Licence
- Preheader: Here’s how to fix it.
- Title image: `titles/LicenceDenied.png` (alt: We Couldn’t Verify Your Licence)
- Body, in order:
  - **Text:** Hi Amara, we couldn’t verify the licence you added.
  - **Callout:** Common fixes: make sure the photo is sharp and not cut off, the licence isn’t expired, and the name matches your account.
  - **Button:** Try again · Contact support

## Hosting

### ListingApproved — CLEANED UP
- Template: `ListingApproved` · Trigger: `listingApproved` · To: host
- Subject: We Approved Your Listing! ✅
- Preheader: Your Escape is live. Guests can book it now.
- Title image: `titles/ListingApproved.png` (alt: You’re Good To Go!)
- Body, in order:
  - **Text:** Hi Dana, your 2017 Ford Escape is live. Guests can find and book it now.
  - **Card:** 2017 Ford Escape · $58 / day · Winnipeg
  - **Card:** 1 · Set up payouts so you get paid. · 2 · Keep your calendar up to date. · 3 · Turn on Instant Book to get more trips.
  - **Button:** View your listing · Read the host guidelines

### ListingDenied — FIXED
- Template: `ListingDenied` · Trigger: `listingDenied` · To: host
- Subject: Your Listing Needs Changes
- Preheader: Here’s what to fix before it can go live.
- Title image: `titles/ListingDenied.png` (alt: Your Listing Needs Changes)
- Body, in order:
  - **Text:** Hi Dana, we couldn’t approve your 2017 Ford Escape yet.
  - **Callout:** Reason: the photos don’t show the whole vehicle. Add at least 4 clear photos — front, back and both sides.
  - **Button:** Edit your listing · Contact support

### PayoutSetupNeeded — NEW EMAIL
- Template: `NEW PayoutSetupNeeded` · Trigger: `payoutSetupNeeded (+ payoutRequirementDue)` · To: host
- Subject: Set Up Payouts To Get Paid
- Preheader: $111.35 is waiting for you.
- Title image: `titles/PayoutSetupNeeded.png` (alt: Set Up Payouts)
- Body, in order:
  - **Text:** Hi Dana, you have $111.35 waiting from Amara’s trip, but we don’t have your payout details yet.
  - **Button:** Set up payouts
  - **Text:** It takes about 3 minutes. Your bank details are handled securely by Stripe.

### PayoutSent — NEW EMAIL
- Template: `NEW PayoutSent` · Trigger: `payoutSent` · To: host
- Subject: Your Payout Is On Its Way 💸
- Preheader: $111.35 to your bank account ending 6789.
- Title image: `titles/PayoutSent.png` (alt: Your Payout Is On Its Way)
- Body, in order:
  - **Text:** Hi Dana, we sent your earnings to your bank.
  - **Card:** Amount · $111.35 · To · Bank •••• 6789 · Expected · Wed, Dec 16 · For · Trip RYR-[####] · Amara
  - **Button:** See your earnings

### PayoutReturned — NEW EMAIL
- Template: `NEW PayoutSentBack` · Trigger: `payoutFailed — replaces the wrong AccountActivityNewPaymentMethod email` · To: host
- Subject: Your Payout Was Sent Back
- Preheader: Update your bank details to get your $111.35.
- Title image: `titles/PayoutReturned.png` (alt: Your Payout Was Sent Back)
- Note: Fixes a bug: today this event sends the “Did you add a new payment method?” email.
- Body, in order:
  - **Text:** Hi Dana, your bank returned a payout of $111.35. This usually means the account details are wrong or the account is closed.
  - **Callout:** Update your payout details and we’ll send it again.
  - **Button:** Update payout details
