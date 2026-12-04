# QA accounts on bedev

These accounts exist only on `https://bedev.rentyourride.ca`. In a development build pointed at bedev, open **QA accounts** on the Welcome screen, or the **QA** button, and tap an account. That signs in without typing. **Sign out to Welcome** returns to the signed-out screens.

The same menu has **Simulate offline** and **Force session expired**. Neither is in a release or TestFlight build. The sign-in endpoint answers only for `qa-*@rentyourride.ca` accounts, and only when the API is bedev.

Times below are Winnipeg time. The ride is **Section 3 QA Ride** (`c9f4286c-cc81-419a-a2bf-dad43a008f7d`), hosted by Section Host. Quinn is the guest on every trip.

## Accounts

| Account | Email | What it has |
| --- | --- | --- |
| Fresh guest, Avery Fresh | qa-fresh@rentyourride.ca | Phone verified, licence not verified. No rides, trips, cards, payout account, or travel credit. Use this for empty screens and the notification pre-prompt. |
| Guest, Quinn Guest | qa-guest@rentyourride.ca | Phone and licence verified. Visa ending 4242 is the default card. Mastercard ending 4444 is also saved. A third card ending 0341 is saved and declines when charged. $25 travel credit. |
| New host, Casey Host | qa-host-new@rentyourride.ca | Phone and licence verified. No rides and no payout account. Use this for list-your-ride from step 1 and the empty host screens. |
| Section Host | qa-host+s3@rentyourride.ca | The existing host. Owns Section 3 QA Ride and the trips below. |

Card `4000 0000 0000 0002` cannot be saved: Stripe declines it as soon as it is attached. A booking was attempted with that card and the bank declined it, so no trip was created. The Card declined screen is what checkout shows for that message. The trip that stays declined is **p** below.

## Trips

| | State | Pickup | Return | Booking |
| --- | --- | --- | --- | --- |
| a | Request waiting for the host. Reply by Dec 4, 8:31 p.m. Accept and Decline are both still available. | Dec 7, 10:00 a.m. | Dec 9, 10:00 a.m. | `98be84b1-5ace-4f6d-8150-4f6c4b36bc69` |
| b | Confirmed | Dec 5, 10:00 a.m. | Dec 7, 10:00 a.m. | `606adf2f-8f7d-4dc8-9b3f-2dfd468a8e09` |
| c | Pickup today. Check-in has not started, for the guest and the host. | Dec 4, 10:00 a.m. | Dec 6, 10:00 a.m. | `825e3233-1199-4343-b98f-98ba83d63895` |
| d | On the trip, with an extension request waiting for the host. Current return is Dec 6; the request asks for Dec 8. | Dec 3, 10:00 a.m. | Dec 6, 10:00 a.m. | `614d43f7-56d1-4ec4-88cb-d848b429deaf` |
| e | Active 10-day trip, started 8 days ago. Week 1 of the host payout has been sent. | Nov 26, 10:00 a.m. | Dec 6, 10:00 a.m. | `0e2d2339-2897-4bfd-a445-948d93e1ec22` |
| f | Checkout started, not finished | Dec 2, 10:00 a.m. | Dec 4, 10:00 a.m. | `aad2788c-9b89-4438-80b0-f281e2970d82` |
| g | Completed. Fuel and extra kilometres were charged. Reviews have not been left. | Dec 1, 10:00 a.m. | Dec 3, 7:00 p.m. | `70794b0a-f563-4306-b1a3-19904593b386` |
| h | Completed. The guest and the host have both left reviews. | Nov 28, 10:00 a.m. | Dec 1, 10:00 a.m. | `8cbdd713-b780-4f13-8f4f-de9dbab72b0e` |
| i | Cancelled by the guest more than 24 hours before pickup. Refunded. | Dec 10, 10:00 a.m. | Dec 12, 10:00 a.m. | `e999bbaa-f886-484d-b4bf-81ae9faeeeea` |
| j | Late cancel by the guest. One day ($58) was kept and the rest was refunded. | Dec 4, 6:00 p.m. | Dec 6, 6:00 p.m. | `f8de6430-9651-47ab-8131-64064d45723c` |
| k | Cancelled by the host. Refunded. | Dec 8, 10:00 a.m. | Dec 10, 10:00 a.m. | `1a9b4397-78d8-493b-8b0d-812bcd61f9b7` |
| l | Request expired (`reply_timeout`). The card authorisation was released. | Dec 13, 10:00 a.m. | Dec 15, 10:00 a.m. | `396f1967-c56a-4262-a166-9c02c5f4f562` |
| m | Declined by the host. | Dec 16, 10:00 a.m. | Dec 18, 10:00 a.m. | `98c01564-45b8-418e-a722-c2026b9b50fb` |
| n | No-show, marked by the host. The guest sees "Were you there?" | Dec 4, 10:00 a.m. | Dec 6, 3:00 p.m. | `0a7a26a5-1cb7-41bc-b75a-2cfc00cbf6f0` |
| o | Ended trip with a breakdown hold still open. | Nov 30, 10:00 a.m. | Dec 3, 10:00 a.m. | `3ec0907a-5e0e-4a4c-a266-586f32f818bc` |
| p | Completed. The after-trip fuel charge was declined on the card ending 0341. | Dec 1, 11:00 a.m. | Dec 4, 1:00 a.m. | `fa62cb6a-8830-4455-84af-d01f95a19b6c` |

Two earlier attempts are still on the account and are not part of the list above. `2d5bcf1d-ae9c-4979-88ee-74d8521982c4` was cancelled so the 10-day trip could be booked for real. `0b749653-de9a-4dce-b958-b1988eb52531` is an extra free cancellation. Ignore both.

## Simulator

Reset the prompts before walking the signed-out screens:

```
xcrun simctl privacy booted reset notifications com.rentyourride.ios
xcrun simctl privacy booted reset location com.rentyourride.ios
```

The in-app notification pre-prompt also stays hidden once `@ryr_notif_prompt_v1` is set. Clear that key, then sign in as Fresh guest.
