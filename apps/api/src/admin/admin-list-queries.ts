/**
 * Safe SQL fragments for admin list endpoints (PG does not short-circuit AND).
 */

/** True when lifecycle.hostPayoutParts is a non-empty JSON array. */
export const HOST_PAYOUT_PARTS_NONEMPTY_SQL = `(
  CASE
    WHEN jsonb_typeof(booking.lifecycle->'hostPayoutParts') = 'array'
    THEN jsonb_array_length(booking.lifecycle->'hostPayoutParts')
    ELSE 0
  END
) > 0`;

/**
 * Booking end epoch ms from booking_dates->>'end'.
 * Only numeric epoch strings — ISO dates must not CAST to BIGINT (500s on bedev).
 */
export const BOOKING_END_MS_SQL = `(
  CASE
    WHEN NULLIF(b.booking_dates->>'end', '') ~ '^[0-9]+$'
    THEN CAST(b.booking_dates->>'end' AS BIGINT)
    ELSE NULL
  END
)`;

export function bookingHasPayoutSignalSql(alias = 'booking'): string {
  const life = `${alias}.lifecycle`;
  return `(
    NULLIF(${life}->>'hostPayoutStatus', '') IS NOT NULL
    OR NULLIF(${life}->>'hostTransferId', '') IS NOT NULL
    OR NULLIF(${life}->>'hostPayoutSupportFlaggedAt', '') IS NOT NULL
    OR NULLIF(${life}->>'hostNextPayoutRetryAt', '') IS NOT NULL
    OR (
      CASE
        WHEN jsonb_typeof(${life}->'hostPayoutParts') = 'array'
        THEN jsonb_array_length(${life}->'hostPayoutParts')
        ELSE 0
      END
    ) > 0
  )`;
}
