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

Seeded for **today = Dec 5, 2026**.

| | State | Pickup | Return | Booking |
| --- | --- | --- | --- | --- |
| a | Request waiting for the host. Reply by Dec 5, 4:09 p.m. Accept and Decline are both still available. | Dec 8, 10:00 a.m. | Dec 10, 10:00 a.m. | `0c32ca64-89e5-4e96-b059-d99f4dfa0dbd` |
| b | Confirmed | Dec 6, 10:00 a.m. | Dec 8, 10:00 a.m. | `f889359d-167b-4705-aa24-dc3ee1971a38` |
| c | Pickup today. Check-in has not started, for the guest and the host. | Dec 5, 10:00 a.m. | Dec 7, 10:00 a.m. | `b6a73f00-ec5b-4a00-ad80-72934211367c` |
| d | On the trip, with an extension request waiting for the host. Current return is Dec 7; the request asks for Dec 9. | Dec 4, 10:00 a.m. | Dec 7, 10:00 a.m. | `680f7342-e53d-4fc7-9b1a-54f9270d8913` |
| e | Active 10-day trip, started 8 days ago. Week 1 of the host payout has been sent. | Nov 27, 10:00 a.m. | Dec 7, 10:00 a.m. | `47f20964-04f4-4204-9a58-d62a1d692bdf` |
| f | Checkout started, not finished | Dec 3, 10:00 a.m. | Dec 5, 10:00 a.m. | `b1e98784-83ba-4610-b810-ac7ab433935a` |
| g | Completed. Fuel and extra kilometres were charged. Reviews have not been left. | Dec 1, 10:00 a.m. | Dec 3, 7:00 p.m. | `2f50950c-4c3c-4302-b630-3dd0980d8cbc` |
| h | Completed. The guest and the host have both left reviews. | Nov 28, 10:00 a.m. | Dec 1, 10:00 a.m. | `f20817ba-ad9d-48dc-bda5-6ce4194ab83b` |
| i | Cancelled by the guest more than 24 hours before pickup. Refunded. | Dec 11, 10:00 a.m. | Dec 13, 10:00 a.m. | `aedc2fc4-a1da-4492-82b1-8a6a5bed5d59` |
| j | Late cancel by the guest. One day ($58) was kept and the rest was refunded. | Dec 4, 6:00 p.m. | Dec 6, 6:00 p.m. | `d96bc9ee-058b-42ee-a389-b46103381757` |
| k | Cancelled by the host. Refunded. | Dec 9, 10:00 a.m. | Dec 11, 10:00 a.m. | `dde6411a-1e4a-45bd-963c-0b23b14e57b8` |
| l | Request expired (`reply_timeout`). The card authorisation was released. | Dec 14, 10:00 a.m. | Dec 16, 10:00 a.m. | `41fa25a8-6068-4299-bb3e-8d69cfe84e39` |
| m | Declined by the host. | Dec 17, 10:00 a.m. | Dec 19, 10:00 a.m. | `23a9d9da-75ab-4c61-b133-09c5fe4d64b0` |
| n | No-show, marked by the host. The guest sees "Were you there?" | Dec 4, 10:00 a.m. | Dec 6, 3:00 p.m. | `9b21eb4a-72bd-47df-b66e-4e471040fda9` |
| o | Ended trip with a breakdown hold still open. | Nov 30, 10:00 a.m. | Dec 3, 10:00 a.m. | `7e87c236-f835-4f10-8c73-3172d2ef3bf5` |
| p | Completed. The after-trip fuel charge was declined on the card ending 0341. | Dec 1, 11:00 a.m. | Dec 4, 1:00 a.m. | `635ea96d-9b98-4577-a1f0-2f1d4a5bbd50` |

Two earlier attempts are still on the account and are not part of the list above. Ignore cancelled `reply_timeout` rows that were replaced when the waiting request was reseeded.

## Simulator

Reset the prompts before walking the signed-out screens:

```
xcrun simctl privacy booted reset notifications com.rentyourride.ios
xcrun simctl privacy booted reset location com.rentyourride.ios
```

The in-app notification pre-prompt also stays hidden once `@ryr_notif_prompt_v1` is set. Clear that key, then sign in as Fresh guest.
