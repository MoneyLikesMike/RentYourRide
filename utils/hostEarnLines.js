import { getHostEarningsBreakdown } from './hostBookingEarnings';

function money(value) {
  const amount = Math.round(Number(value) * 100) / 100;
  const sign = amount < 0 ? '−' : '';
  return `${sign}$${Math.abs(amount).toFixed(2)}`;
}

/** Receipt rows for the host request screen. Uses the saved host total when the API stored one. */
export function hostEarnLines(booking) {
  const pricing = booking?.pricing || {};
  const days = Math.max(1, Number(pricing.tripDays || pricing.days || 1));
  const rate = Number(pricing.pricePerDay || 0);
  const trip = Number(pricing.discountedTripSubtotal ?? pricing.baseTripSubtotal ?? rate * days);
  const earned = getHostEarningsBreakdown(booking);
  const lines = [
    { label: `$${Math.round(rate)} × ${days} day${days === 1 ? '' : 's'}`, amount: money(trip) },
    { label: 'Rent Your Ride fee', detail: '25% of the daily rate', amount: `−${money(earned.serviceFee)}` },
  ];
  (Array.isArray(booking?.extras) ? booking.extras : []).forEach((extra) => {
    const amount = Number(extra?.amount);
    if (!(amount > 0)) return;
    lines.push({
      label: extra.label || extra.name || 'Extra',
      detail: 'Paid to you in full',
      amount: money(amount),
    });
  });
  const delivery = Number(pricing.selectedDeliveryFee || pricing.deliveryFee || 0);
  if (delivery > 0) lines.push({ label: 'Delivery, both ways', amount: money(delivery) });
  return { lines, net: earned.net, days, rate };
}
