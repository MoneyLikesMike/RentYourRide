import { getHostEarningsBreakdown } from './hostBookingEarnings';
import { bookingServiceFeeRate, serviceFeeOfDailyRateDetail } from './serviceFeeRateLabel';
import { moneyLabel, tripCharge } from './tripQuote';

/** Receipt rows for the host request screen. The daily line is the rate times the days, before any weekly discount. */
export function hostEarnLines(booking) {
  const charge = tripCharge(booking);
  const earned = getHostEarningsBreakdown(booking);
  const lines = [
    {
      label: `$${Math.round(charge.rate)} × ${charge.days} day${charge.days === 1 ? '' : 's'}`,
      amount: moneyLabel(charge.base),
    },
  ];
  if (charge.savings > 0) {
    lines.push({ label: `${charge.discountKind} discount`, amount: `−${moneyLabel(charge.savings)}` });
  }
  lines.push({
    label: 'Service fee',
    detail: serviceFeeOfDailyRateDetail(bookingServiceFeeRate(booking)),
    amount: `−${moneyLabel(earned.serviceFee)}`,
  });
  (Array.isArray(booking?.extras) ? booking.extras : []).forEach((extra) => {
    const amount = Number(extra?.amount);
    if (!(amount > 0)) return;
    lines.push({
      label: extra.label || extra.name || 'Extra',
      detail: 'Paid to you in full',
      amount: moneyLabel(amount),
    });
  });
  const pricing = booking?.pricing || {};
  const delivery = Number(pricing.selectedDeliveryFee || pricing.deliveryFee || 0);
  if (delivery > 0) lines.push({ label: 'Delivery, both ways', amount: moneyLabel(delivery) });
  return { lines, net: earned.net, days: charge.days, rate: charge.rate };
}
