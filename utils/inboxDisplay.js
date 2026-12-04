const GENERIC_TITLE = /^(rent your ride|notification)$/i;

const TITLES = {
  booking_request: 'New request',
  booking_approved: 'Trip confirmed',
  booking_denied: 'Request declined',
  trip_cancelled: 'Trip cancelled',
  payoutSent: 'Payout on the way',
  payoutFailed: 'Payout sent back',
};

/** Strip the SMS prefix and a car-name fragment such as "cancel)". */
export function presentInboxText(text) {
  return String(text || '')
    .replace(/^Rent Your Ride:\s*/gi, '')
    .replace(/(^|[\s·])[A-Za-z][A-Za-z-]*\)/g, '$1')
    .replace(/\s*·\s*·\s*/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function titleFromBody(body) {
  if (/would like to book/i.test(body)) return 'New request';
  if (/request expired/i.test(body)) return 'Request expired';
  if (/cancelled/i.test(body)) return 'Trip cancelled';
  return '';
}

/** Old rows stored "Rent Your Ride" as the title. Give them a real one. */
export function presentInboxTitle(title, type, body) {
  const clean = presentInboxText(title);
  const text = presentInboxText(body);
  if (clean && !GENERIC_TITLE.test(clean)) return clean;
  return TITLES[type] || titleFromBody(text) || 'Update';
}
