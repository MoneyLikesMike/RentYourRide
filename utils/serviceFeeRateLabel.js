/** Default platform host service fee when no override is stored. */
export const DEFAULT_SERVICE_FEE_RATE = 0.25;

/**
 * Resolve a host/booking fee rate to a usable fraction.
 * Null/invalid → 25%. Valid range is (0, 1).
 */
export function resolveServiceFeeRate(rate) {
  if (rate == null || rate === '') return DEFAULT_SERVICE_FEE_RATE;
  const n = Number(rate);
  if (!Number.isFinite(n) || n <= 0 || n >= 1) return DEFAULT_SERVICE_FEE_RATE;
  return n;
}

/** Rate saved on the booking, or the default. */
export function bookingServiceFeeRate(booking) {
  return resolveServiceFeeRate(booking?.pricing?.serviceFeeRate);
}

/** "10%" / "12.5%" / "25%" — no trailing .0 */
export function serviceFeePercentLabel(rate) {
  const pct = resolveServiceFeeRate(rate) * 100;
  return `${parseFloat(pct.toFixed(4))}%`;
}

/** "10% of the daily rate" */
export function serviceFeeOfDailyRateDetail(rate) {
  return `${serviceFeePercentLabel(rate)} of the daily rate`;
}

/** "After the 10% service fee" */
export function afterServiceFeeLabel(rate) {
  return `After the ${serviceFeePercentLabel(rate)} service fee`;
}
