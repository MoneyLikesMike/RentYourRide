/**
 * Creates the bedev QA trips with real Stripe test charges.
 * Safe to re-run: each letter keeps its booking, and finished steps are skipped.
 * No passwords or tokens are printed.
 */
const BASE = 'https://bedev.rentyourride.ca';
const LISTING_FALLBACK = 'c9f4286c-cc81-419a-a2bf-dad43a008f7d';

async function api(path, { method = 'GET', token, body, idem } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(idem ? { 'Idempotency-Key': idem } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { message: text };
  }
  if (!res.ok) {
    const message = Array.isArray(json?.message) ? json.message.join(', ') : json?.message || text;
    const err = new Error(`${method} ${path} ${res.status} ${message}`);
    err.status = res.status;
    err.body = json;
    throw err;
  }
  return json;
}

function tokenOf(login) {
  return login?.token?.accessToken || login?.accessToken;
}

function unwrap(payload) {
  return payload?.dto || payload;
}

function wall(daysFromToday, hour, minute = 0) {
  const [year, month, day] = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Winnipeg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()).split('-').map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day, 18, 0));
  const hourThere = Number(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Winnipeg',
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(probe));
  return Date.UTC(year, month - 1, day + daysFromToday, hour - (hourThere - 18), minute);
}

function label(ms) {
  if (!ms) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Winnipeg',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms));
}

async function login(email) {
  const data = await api('/v1/auth/qa-login', { method: 'POST', body: { email } });
  const token = tokenOf(data);
  if (!token) throw new Error(`No token for ${email}`);
  return { token, user: data.user };
}

async function main() {
  const fresh = await login('qa-fresh@rentyourride.ca');
  const guest = await login('qa-guest@rentyourride.ca');
  const hostNew = await login('qa-host-new@rentyourride.ca');
  const host = await login('qa-host+s3@rentyourride.ca');
  const ready = await api('/v1/dev/qa/ready', { method: 'POST', token: guest.token, body: {} });
  const visa = ready.visaId;
  const declined = ready.declinedId;
  const rawDeclined = ready.rawDeclinedId;
  if (!visa || !declined) throw new Error('QA guest is missing a saved test card');

  const listings = await api('/v1/host/listings', { token: host.token }).catch(() => []);
  const rows = Array.isArray(listings) ? listings : listings?.items || listings?.listings || [];
  const listing = rows.find((row) => row.published !== false) || rows[0];
  const listingId = listing?.id || LISTING_FALLBACK;

  const existing = await api('/v1/bookings?role=guest', { token: guest.token });
  const list = Array.isArray(existing) ? existing : existing?.items || [];
  const byLetter = {};
  for (const row of list) {
    if (row.qaLetter) byLetter[row.qaLetter] = row;
  }

  async function refresh(letter) {
    const next = unwrap(await api(`/v1/bookings/${byLetter[letter].id}`, { token: guest.token }));
    byLetter[letter] = next;
    return next;
  }

  async function ensure(letter, slot) {
    const existing = byLetter[letter];
    // Recreate the waiting request when the previous one timed out — do not
    // delete paid / transferred bookings for other letters.
    const needsFreshWaiting =
      letter === 'a' &&
      existing &&
      existing.status === 'cancelled' &&
      String(existing.cancelReason || existing.lifecycle?.cancelReason || '') === 'reply_timeout';
    if (existing && !needsFreshWaiting) return existing;
    const threeDay = new Set(['d', 'g', 'h', 'n', 'o', 'p']);
    const length = letter === 'e' ? 10 : threeDay.has(letter) ? 3 : 2;
    const start = wall(400 + slot * 14, 10);
    const end = wall(400 + slot * 14 + length, 10);
    const created = unwrap(await api('/v1/bookings', {
      method: 'POST',
      token: guest.token,
      idem: needsFreshWaiting ? `qa-scenario-${letter}-${Date.now()}` : `qa-scenario-${letter}`,
      body: {
        listingId,
        bookingDates: {
          start,
          end,
          startTime: '10:00 AM',
          endTime: '10:00 AM',
          timeZone: 'America/Winnipeg',
        },
        selectedPaymentMethod: { id: visa },
        instantBooking: false,
      },
    }));
    byLetter[letter] = created;
    await shift(letter, start, end);
    process.stdout.write(`booked ${letter} ${created.id} ${created.status}\n`);
    return byLetter[letter];
  }

  async function accept(letter) {
    if (byLetter[letter].status !== 'pending_host') return byLetter[letter];
    byLetter[letter] = unwrap(await api(`/v1/bookings/${byLetter[letter].id}/accept`, {
      method: 'POST',
      token: host.token,
      body: {},
    }));
    return byLetter[letter];
  }

  async function shift(letter, start, end, times = {}) {
    byLetter[letter] = unwrap(await api(`/v1/dev/qa/bookings/${byLetter[letter].id}/clock`, {
      method: 'POST',
      token: guest.token,
      body: {
        start,
        end,
        startTime: times.startTime || '10:00 AM',
        endTime: times.endTime || '10:00 AM',
        letter,
        ...(times.createdAt ? { createdAt: times.createdAt } : {}),
        ...(times.pickedUpAt ? { pickedUpAt: times.pickedUpAt } : {}),
        ...(times.returnedAt ? { returnedAt: times.returnedAt } : {}),
        ...(times.checkInDone ? { checkInDone: true } : {}),
      },
    }));
    return byLetter[letter];
  }

  async function go(letter, path) {
    try {
      const next = unwrap(await api(`/v1/bookings/${byLetter[letter].id}/${path}`, {
        method: 'POST',
        token: host.token,
        body: {},
      }));
      if (next?.status) byLetter[letter] = next;
      else await refresh(letter);
    } catch (err) {
      if (!/Invalid transition/.test(err.message)) throw err;
      await refresh(letter);
    }
    return byLetter[letter];
  }

  async function readings(id, phase, odometerKm, fuel) {
    await api(`/v1/bookings/${id}/readings`, {
      method: 'POST',
      token: host.token,
      body: { phase, odometerKm, fuel },
    });
  }

  // Keep the existing lettered bookings and move them into place.
  // Deleting trips after they have sent a host transfer leaves orphaned test money in Stripe.

  const letters = 'abcdefghijklmno'.split('');
  for (let i = 0; i < letters.length; i += 1) {
    await ensure(letters[i], i);
  }

  const open = (letter, statuses) => statuses.includes(byLetter[letter].status);

  if (open('d', ['pending_host', 'confirmed', 'checkin_pending', 'active'])) {
    await accept('d');
    if (byLetter.d.status === 'confirmed') await go('d', 'checkin/start');
    if (byLetter.d.status === 'checkin_pending') await go('d', 'trip/start');
    const dEnd = wall(2, 10);
    await shift('d', wall(-1, 10), dEnd);
    if (byLetter.d.status === 'active') {
      try {
        byLetter.d = unwrap(await api(`/v1/bookings/${byLetter.d.id}/extension`, {
          method: 'POST',
          token: guest.token,
          body: { newEndMs: dEnd + 2 * 24 * 60 * 60 * 1000 },
        }));
      } catch (err) {
        if (!/already pending/.test(err.message)) throw err;
        await refresh('d');
      }
    }
  } else {
    await shift('d', wall(-1, 10), wall(2, 10));
  }
  process.stdout.write(`d ${byLetter.d.status}\n`);

  await shift('a', wall(3, 10), wall(5, 10));
  process.stdout.write(`a ${byLetter.a.status} ${byLetter.a.pricing?.tripDays}d $${byLetter.a.pricing?.discountedTripSubtotal} + $${byLetter.a.pricing?.tripFee}\n`);

  if (open('b', ['pending_host'])) await accept('b');
  await shift('b', wall(1, 10), wall(3, 10));
  process.stdout.write(`b ${byLetter.b.status} ${byLetter.b.pricing?.tripDays}d $${byLetter.b.pricing?.baseTripSubtotal}\n`);

  if (open('c', ['pending_host'])) await accept('c');
  await shift('c', wall(0, 10), wall(2, 10));
  process.stdout.write(`c ${byLetter.c.status}\n`);

  if (open('e', ['pending_host', 'confirmed', 'checkin_pending', 'active'])) {
    await accept('e');
    if (byLetter.e.status === 'confirmed') await go('e', 'checkin/start');
    if (byLetter.e.status === 'checkin_pending') await go('e', 'trip/start');
    const eStart = wall(-8, 10);
    await shift('e', eStart, wall(2, 10), { checkInDone: true, pickedUpAt: eStart });
    await api(`/v1/dev/qa/bookings/${byLetter.e.id}/settle`, { method: 'POST', token: host.token, body: {} });
    await refresh('e');
  }
    process.stdout.write(`e ${byLetter.e.status} ${byLetter.e.pricing?.tripDays}d $${byLetter.e.pricing?.baseTripSubtotal}\n`);

  if (open('f', ['pending_host', 'confirmed', 'checkin_pending', 'active', 'checkout_pending'])) {
    await accept('f');
    if (byLetter.f.status === 'confirmed') await go('f', 'checkin/start');
    if (byLetter.f.status === 'checkin_pending') await go('f', 'trip/start');
    await shift('f', wall(-2, 10), wall(0, 8));
    if (byLetter.f.status === 'active') await go('f', 'checkout/start');
  }
  process.stdout.write(`f ${byLetter.f.status}\n`);

  if (open('g', ['pending_host', 'confirmed', 'checkin_pending', 'active', 'checkout_pending'])) {
    await accept('g');
    if (byLetter.g.status === 'confirmed') await go('g', 'checkin/start');
    if (byLetter.g.status === 'checkin_pending') await go('g', 'trip/start');
    const gStart = wall(-3, 10);
    const gEnd = Date.now() - 18 * 60 * 60 * 1000;
    await shift('g', gStart, gEnd, { endTime: '7:00 PM', checkInDone: true, pickedUpAt: gStart, returnedAt: gEnd });
    if (byLetter.g.status === 'active') await go('g', 'checkout/start');
    if (byLetter.g.status === 'checkout_pending') {
      await readings(byLetter.g.id, 'check-in', 10000, 'F');
      await readings(byLetter.g.id, 'return', 10650, '1/2');
      await api(`/v1/bookings/${byLetter.g.id}/after-trip-charges`, {
        method: 'POST',
        token: host.token,
        body: { items: [{ type: 'extra_km' }, { type: 'fuel' }] },
      });
      await refresh('g');
    }
  }
  process.stdout.write(`g ${byLetter.g.status} ${byLetter.g.afterTripCharges?.status || ''}\n`);

  if (open('h', ['pending_host', 'confirmed', 'checkin_pending', 'active'])) {
    await accept('h');
    if (byLetter.h.status === 'confirmed') await go('h', 'checkin/start');
    if (byLetter.h.status === 'checkin_pending') await go('h', 'trip/start');
    await shift('h', wall(-6, 10), wall(-3, 10));
    if (byLetter.h.status === 'active') {
      await api(`/v1/bookings/${byLetter.h.id}/complete`, { method: 'POST', token: host.token, body: {} });
    }
    await refresh('h');
  }
  if (!byLetter.h.guestReviewSubmittedAt) {
    await api(`/v1/bookings/${byLetter.h.id}/reviews`, {
      method: 'POST',
      token: guest.token,
      body: { rating: 5, text: 'Easy pickup and a smooth trip.', role: 'guest' },
    });
  }
  if (!byLetter.h.hostReviewSubmittedAt) {
    await api(`/v1/bookings/${byLetter.h.id}/reviews`, {
      method: 'POST',
      token: host.token,
      body: { rating: 5, text: 'Took care of the ride.', role: 'host' },
    });
  }
  await refresh('h');
  process.stdout.write(`h ${byLetter.h.status}\n`);

  if (open('i', ['pending_host', 'confirmed'])) {
    await accept('i');
    await shift('i', wall(6, 10), wall(8, 10));
    await api(`/v1/bookings/${byLetter.i.id}/cancel`, {
      method: 'POST',
      token: guest.token,
      body: { cancelReason: 'Plans changed' },
    });
    await refresh('i');
  } else {
    await shift('i', wall(6, 10), wall(8, 10));
  }
  process.stdout.write(`i ${byLetter.i.status}\n`);

  if (open('j', ['pending_host', 'confirmed'])) {
    await accept('j');
    await shift('j', wall(0, 18), wall(2, 18), { startTime: '6:00 PM', endTime: '6:00 PM', createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000 });
    await api(`/v1/bookings/${byLetter.j.id}/cancel`, {
      method: 'POST',
      token: guest.token,
      body: { cancelReason: 'Cannot make pickup' },
    });
    await refresh('j');
  }
  process.stdout.write(`j ${byLetter.j.status}\n`);

  if (open('k', ['pending_host', 'confirmed'])) {
    await accept('k');
    await shift('k', wall(4, 10), wall(6, 10));
    await api(`/v1/bookings/${byLetter.k.id}/cancel`, {
      method: 'POST',
      token: host.token,
      body: { cancelReason: 'Ride needs a repair' },
    });
    await refresh('k');
  } else {
    await shift('k', wall(4, 10), wall(6, 10));
  }
  process.stdout.write(`k ${byLetter.k.status}\n`);

  await shift('l', wall(9, 10), wall(11, 10));
  if (byLetter.l.status === 'pending_host') {
    await api(`/v1/dev/qa/bookings/${byLetter.l.id}/expire`, { method: 'POST', token: host.token, body: {} });
    await refresh('l');
  }
  process.stdout.write(`l ${byLetter.l.status}\n`);

  await shift('m', wall(12, 10), wall(14, 10));
  if (byLetter.m.status === 'pending_host') {
    await api(`/v1/bookings/${byLetter.m.id}/decline`, {
      method: 'POST',
      token: host.token,
      body: { reason: 'Those dates are no longer free' },
    });
    await refresh('m');
  }
  process.stdout.write(`m ${byLetter.m.status}\n`);

  if (open('n', ['pending_host', 'confirmed'])) {
    await accept('n');
    await shift('n', wall(0, 10), wall(2, 15), { endTime: '3:00 PM' });
    if (byLetter.n.status === 'confirmed') {
      await api(`/v1/bookings/${byLetter.n.id}/no-show`, { method: 'POST', token: host.token, body: {} });
      await refresh('n');
    }
  }
  process.stdout.write(`n ${byLetter.n.status}\n`);

  if (open('o', ['pending_host', 'confirmed', 'checkin_pending', 'active'])) {
    await accept('o');
    if (byLetter.o.status === 'confirmed') await go('o', 'checkin/start');
    if (byLetter.o.status === 'checkin_pending') await go('o', 'trip/start');
    if (!byLetter.o.breakdownHold?.reportedAt) {
      await api(`/v1/bookings/${byLetter.o.id}/breakdown-hold`, {
        method: 'POST',
        token: guest.token,
        body: {},
      });
    }
    if (byLetter.o.status === 'active') {
      await api(`/v1/bookings/${byLetter.o.id}/complete`, { method: 'POST', token: host.token, body: {} });
    }
    await shift('o', wall(-4, 10), wall(-1, 10));
  }
  process.stdout.write(`o ${byLetter.o.status}\n`);

  let declinedBook = null;
  if (rawDeclined) {
    try {
      await api('/v1/bookings', {
        method: 'POST',
        token: guest.token,
        idem: 'qa-scenario-declined-card',
        body: {
          listingId,
          bookingDates: {
            start: wall(80, 10),
            end: wall(82, 10),
            startTime: '10:00 AM',
            endTime: '10:00 AM',
            timeZone: 'America/Winnipeg',
          },
          selectedPaymentMethod: { id: rawDeclined },
          instantBooking: false,
        },
      });
      declinedBook = 'unexpected success';
    } catch (err) {
      declinedBook = err.message;
    }
  } else {
    declinedBook = '0002 card was not created';
  }
  process.stdout.write(`declined book: ${declinedBook}\n`);

  await ensure('p', 16);
  if (open('p', ['pending_host', 'confirmed', 'checkin_pending', 'active', 'checkout_pending'])) {
    await accept('p');
    if (byLetter.p.status === 'confirmed') await go('p', 'checkin/start');
    if (byLetter.p.status === 'checkin_pending') await go('p', 'trip/start');
    const pStart = wall(-3, 11);
    const pEnd = Date.now() - 12 * 60 * 60 * 1000;
    await shift('p', pStart, pEnd, { startTime: '11:00 AM', endTime: '1:00 AM', checkInDone: true, pickedUpAt: pStart, returnedAt: pEnd });
    if (byLetter.p.status === 'active') await go('p', 'checkout/start');
    if (byLetter.p.status === 'checkout_pending' && byLetter.p.afterTripCharges?.status !== 'declined') {
      await readings(byLetter.p.id, 'check-in', 20000, 'F');
      await readings(byLetter.p.id, 'return', 20120, '1/2');
      await api('/v1/dev/qa/default-card', {
        method: 'POST',
        token: guest.token,
        body: { paymentMethodId: declined },
      });
      await api(`/v1/bookings/${byLetter.p.id}/payment-method`, {
        method: 'PATCH',
        token: guest.token,
        body: { paymentMethodId: declined },
      });
      const charged = await api(`/v1/bookings/${byLetter.p.id}/after-trip-charges`, {
        method: 'POST',
        token: host.token,
        body: { items: [{ type: 'fuel' }] },
      });
      process.stdout.write(`p charge ${charged.status}\n`);
      await refresh('p');
    }
  }
  await api('/v1/dev/qa/default-card', {
    method: 'POST',
    token: guest.token,
    body: { paymentMethodId: visa },
  });
  await api('/v1/dev/qa/credit', { method: 'POST', token: guest.token, body: {} });

  const summary = [];
  for (const letter of 'abcdefghijklmnop') {
    if (!byLetter[letter]) continue;
    await refresh(letter);
    const row = byLetter[letter];
    summary.push({
      letter,
      id: row.id,
      status: row.status,
      start: label(row.bookingDates?.start),
      end: label(row.bookingDates?.end),
      charges: row.afterTripCharges?.status || null,
      cancel: row.cancelReason || row.cancelledBy || row.cancellation?.reason || null,
      noShow: Boolean(row.noShow),
      extension: row.status === 'extension_pending' || Boolean(row.extension),
      reviews: Boolean(row.guestReviewSubmittedAt && row.hostReviewSubmittedAt),
      payoutParts: Array.isArray(row.hostPayoutParts) ? row.hostPayoutParts.map((part) => part.status || part.state) : null,
      hold: row.breakdownHold?.reportedAt ? 'open' : null,
    });
  }

  console.log(JSON.stringify({
    users: {
      fresh: fresh.user?.id,
      guest: guest.user?.id,
      hostNew: hostNew.user?.id,
      host: host.user?.id,
    },
    listingId,
    cards: { visaLast4: '4242', mastercardLast4: '4444', declineOnChargeLast4: '0341' },
    declinedBook,
    credits: 25,
    bookings: summary,
  }, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
