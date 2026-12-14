import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BookingNotificationContext, reviewVars } from './booking-context';
import { assertSendCovers } from './email-v2-test-utils';
import {
  messagePreview,
  nameInitial,
  newMessageToGuestVars,
  newMessageToHostVars,
  reviewReminderGuestVars,
  reviewReminderHostVars,
  withReviewReceivedV2,
  type ReviewTripInput,
} from './email-vars-reviews';
import type { BookingEntity } from '../entities/booking.entity';
import type { UserEntity } from '../entities/user.entity';

const ORIGIN = 'https://fedev.rentyourride.ca';
const trip: ReviewTripInput = {
  hostFirst: 'Dana',
  guestFirst: 'Amara',
  hostAvatar: 'https://example/host.jpg',
  guestAvatar: 'https://example/guest.jpg',
  vehicle: '2017 Ford Escape',
  cover: 'https://example/car.jpg',
  dateRange: 'Dec 9 – 10',
  bookingId: '4821abcd-0000-0000-0000-000000000000',
  webOrigin: ORIGIN,
};

describe('review reminder vars', () => {
  it('guest email keeps the legacy host name and avatar and links to the review', async () => {
    const vars = reviewReminderGuestVars(trip);
    assert.equal(vars['Host.FirstName'][0], 'Dana');
    assert.equal(vars['Host.Avatar'][0], 'https://example/host.jpg');
    assert.equal(vars['Vehicle.ShortName'][0], 'Escape');
    assert.equal(vars['Booking.TripCode'][0], 'RYR-4821');
    assert.equal(vars['Url.TripReview'][0], `${ORIGIN}/profile/trips/${trip.bookingId}/review`);
    await assertSendCovers('WriteAReviewGuest', vars);
  });

  it('host email keeps the guest avatar and does not put the car photo next to their name', async () => {
    const vars = reviewReminderHostVars(trip);
    assert.equal(vars['Renter.Avatar'][0], 'https://example/guest.jpg');
    assert.equal(vars['Vehicle.CoverImage'][0], '');
    assert.equal(vars['Booking.DateRangeShort'][0], 'Dec 9 – 10');
    await assertSendCovers('WriteAReviewForGuestName', vars);
  });
});

describe('review received vars', () => {
  const guest = { firstName: 'Amara' } as UserEntity;
  const host = { firstName: 'Dana' } as UserEntity;
  const booking = {
    id: trip.bookingId,
    listingSnapshot: { title: '2017 Ford Escape' },
    lifecycle: {
      guestReview: { rating: 5, text: 'Super clean and easy pick-up.' },
      hostReview: { rating: 4, text: '' },
    },
  } as unknown as BookingEntity;
  const ctx = new BookingNotificationContext(booking, guest, host);

  it('tells the host about the guest review', async () => {
    const vars = withReviewReceivedV2(ctx.reviewReceivedVars('guest'), {
      vehicle: '2017 Ford Escape',
      bookingId: trip.bookingId,
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Review.Stars'][0], '★★★★★');
    assert.equal(vars['Review.StarsLabel'][0], '5 stars');
    assert.equal(vars['Review.Comment'][0], 'Super clean and easy pick-up.');
    await assertSendCovers('GuestNameWroteAReview', vars);
  });

  it('tells the guest about the host review and allows an empty comment', async () => {
    const vars = withReviewReceivedV2(ctx.reviewReceivedVars('host'), {
      vehicle: '2017 Ford Escape',
      bookingId: trip.bookingId,
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Review.StarsLabel'][0], '4 stars');
    assert.equal(vars['Review.Comment'][0], '');
    await assertSendCovers('HostWroteYouAReview', vars);
  });

  it('still clamps a rating through reviewVars', () => {
    assert.equal(reviewVars({ rating: 9 })['Review.Stars'][0], '★★★★★');
  });
});

describe('new message vars', () => {
  const message = 'Hi Amara! The keys are in the lockbox by the side door. I’ll send the code the morning of your trip.';

  it('guest email keeps Host.MessageFromHost and previews a short line', async () => {
    const vars = newMessageToGuestVars({
      hostFirst: 'Dana',
      guestFirst: 'Amara',
      vehicle: '2017 Ford Escape',
      cover: 'https://example/car.jpg',
      message,
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Host.MessageFromHost'][0], message);
    assert.equal(vars['Sender.Initial'][0], 'D');
    assert.equal(vars['Message.Preview'][0], messagePreview(message));
    assert.ok(vars['Message.Preview'][0].length < message.length);
    assert.equal(vars['Url.Messages'][0], `${ORIGIN}/messages`);
    await assertSendCovers('NewMessageFromHost', vars);
  });

  it('host email keeps Renter.MessageFromRenter (Pinpoint name NewMessageFromRenter)', async () => {
    const vars = newMessageToHostVars({
      hostFirst: 'Dana',
      guestFirst: 'Amara',
      vehicle: '2017 Ford Escape',
      cover: '',
      message: 'On our way',
      webOrigin: ORIGIN,
    });
    assert.equal(vars['Renter.MessageFromRenter'][0], 'On our way');
    assert.equal(vars['Message.Preview'][0], 'On our way');
    assert.equal(nameInitial(''), '');
    await assertSendCovers('NewMessageFromRenter', vars);
  });

  it('gives an empty message a readable preview', () => {
    assert.equal(messagePreview('   '), 'Open the conversation to read it.');
  });
});
