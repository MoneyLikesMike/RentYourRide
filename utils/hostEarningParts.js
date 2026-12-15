/** The host's earnings card for a trip that was extended: the trip and each extension on their own rows. */

const plural = (days) => `${days} day${days === 1 ? '' : 's'}`;

function dollars(value) {
  const n = Math.round(Number(value) * 100) / 100;
  return Number.isFinite(n) ? `$${Math.abs(n).toFixed(2)}` : '';
}

export function earningParts(booking) {
  const parts = booking?.earningParts;
  return Array.isArray(parts) && parts.length > 1 ? parts : null;
}

/** "$58 × 2 days" for the trip, then the same for each extension. A discount sits under its own part. Null if never extended. */
export function earningPartRows(booking, discountKind = 'Weekly') {
  const parts = earningParts(booking);
  if (!parts) return null;
  const rows = [];
  parts.forEach((part) => {
    if (part.days <= 0 && part.base <= 0) return;
    rows.push({ label: `$${Math.round(part.rate)} × ${plural(part.days)}`, detail: part.label, amount: dollars(part.base) });
    if (part.discount > 0) rows.push({ label: `${discountKind} discount`, detail: part.label, amount: `−${dollars(part.discount)}` });
  });
  return rows;
}

/** One service fee across every part. */
export function earningPartsServiceFee(booking) {
  const parts = earningParts(booking);
  return parts ? Math.round(parts.reduce((sum, part) => sum + Number(part.serviceFee || 0), 0) * 100) / 100 : null;
}
