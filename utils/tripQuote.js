function dollars(value) {
  const amount = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(amount) ? amount : 0;
}

/**
 * The price a screen should show. Always the amounts saved when the trip was
 * charged. A new quote uses the 24-hour rule; a saved booking is not re-priced
 * from its dates on screen.
 */
export function tripCharge(booking) {
  const pricing = booking?.pricing || {};
  const days = Math.max(1, Math.round(Number(pricing.tripDays) || 1));
  const rate = Number(pricing.pricePerDay || booking?.listingSnapshot?.pricePerDay || 0);
  const base = dollars(pricing.baseTripSubtotal ?? rate * days);
  const savings = Math.max(0, dollars(pricing.tripDiscountSavings || 0));
  const discountKind = pricing.appliesMonthlyDiscount ? 'Monthly' : 'Weekly';
  const sub = dollars(pricing.discountedTripSubtotal ?? base - savings);
  const fee = dollars(pricing.tripFee || 0);
  const hostFee = dollars(pricing.serviceFee || 0);
  const hostNet = dollars(pricing.hostReceiveTotal || 0);
  const guestTotal = dollars(pricing.grandTotal ?? sub + fee);
  return { days, rate, base, savings, discountKind, sub, fee, hostFee, hostNet, guestTotal };
}

export function moneyLabel(value) {
  const amount = dollars(value);
  const sign = amount < 0 ? '−' : '';
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}

/** Guest receipt rows for the trip itself. Extras are added by the screen. */
export function guestTripLines(booking) {
  const charge = tripCharge(booking);
  const lines = [{
    label: `${moneyLabel(charge.rate)} × ${charge.days} day${charge.days === 1 ? '' : 's'}`,
    amount: moneyLabel(charge.base),
  }];
  if (charge.savings > 0) {
    lines.push({
      label: `${charge.discountKind} discount`,
      amount: `−${moneyLabel(charge.savings)}`,
    });
  }
  if (charge.fee > 0) lines.push({ label: 'Trip fee (10%)', amount: moneyLabel(charge.fee) });
  return { lines, total: charge.guestTotal, days: charge.days };
}

/** Split a bundled after-trip item and add the processing fee so the rows sum to the charge. */
export function afterTripGuestLines(charges) {
  const items = Array.isArray(charges?.items) ? charges.items : [];
  const lines = [];
  items.forEach((item) => {
    const detail = String(item?.detail || '');
    const split = detail.match(/\$(\d+(?:\.\d+)?)\s*\+\s*\$(\d+(?:\.\d+)?)/);
    if (split) {
      lines.push({ label: item.label || 'Charge', amount: Number(split[1]) });
      lines.push({ label: 'Inconvenience fee', amount: Number(split[2]) });
      return;
    }
    const cents = Number(item?.guestCents);
    if (cents > 0) lines.push({ label: item.label || 'Charge', amount: cents / 100 });
  });
  const processing = Number(charges?.processingCents) || 0;
  if (processing > 0) lines.push({ label: 'Processing fee', amount: processing / 100 });
  const tripFee = Number(charges?.tripFeeCents) || 0;
  if (tripFee > 0) lines.push({ label: 'Trip fee', amount: tripFee / 100 });
  return lines;
}
