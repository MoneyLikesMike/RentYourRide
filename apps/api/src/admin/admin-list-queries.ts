/**
 * Safe SQL fragments for admin list endpoints.
 *
 * PG does not short-circuit AND (jsonb_array_length / CAST).
 * TypeORM also treats `:name` inside `::name` as a bound parameter — never use
 * Postgres `::type` casts in QueryBuilder strings; always CAST(... AS type).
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
 * Accepts integer or decimal epoch strings (bedev has "1791817200000.000000").
 * CASE-guarded so non-numeric ISO ends never CAST.
 */
export const BOOKING_END_MS_SQL = `(
  CASE
    WHEN NULLIF(b.booking_dates->>'end', '') ~ '^[0-9]+([.][0-9]+)?$'
    THEN CAST(FLOOR(CAST(b.booking_dates->>'end' AS NUMERIC)) AS BIGINT)
    ELSE NULL
  END
)`;

/**
 * Licence SQL uses alias `member` (not `user` — reserved in Postgres and breaks
 * raw EXISTS fragments with "syntax error at or near '.'").
 */
export function licenceExpiryEndMsSql(alias = 'member'): string {
  return `(
  CASE
    WHEN ${alias}.license_expires_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
    THEN (
      EXTRACT(
        EPOCH FROM (
          CAST(LEFT(${alias}.license_expires_at, 10) AS date) + INTERVAL '1 day'
        )
      ) * 1000
    )
    ELSE NULL
  END
)`;
}

/**
 * Trip continues after the guest's licence expiry.
 * All casts are CASE-guarded; no Postgres `::type` (TypeORM-safe).
 */
export function licenceTripAfterExpirySql(alias = 'member'): string {
  const expiryEnd = licenceExpiryEndMsSql(alias);
  return `EXISTS (
  SELECT 1 FROM bookings b
  WHERE b.guest_user_id = ${alias}.id
    AND b.status NOT IN ('cancelled', 'declined', 'no_show')
    AND ${BOOKING_END_MS_SQL} IS NOT NULL
    AND ${expiryEnd} IS NOT NULL
    AND ${BOOKING_END_MS_SQL} > ${expiryEnd}
)`;
}

/** Expiring-in-30-days window (TypeORM-safe CAST). */
export function licenceExpiringWindowSql(alias = 'member'): string {
  return `(
  ${alias}.license_expires_at ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}'
  AND CAST(LEFT(${alias}.license_expires_at, 10) AS date) >= CURRENT_DATE
  AND CAST(LEFT(${alias}.license_expires_at, 10) AS date) <= (CURRENT_DATE + INTERVAL '30 days')
)`;
}

/** @deprecated use licenceTripAfterExpirySql('member') */
export const LICENCE_TRIP_AFTER_EXPIRY_SQL = licenceTripAfterExpirySql('member');
/** @deprecated use licenceExpiringWindowSql('member') */
export const LICENCE_EXPIRING_WINDOW_SQL = licenceExpiringWindowSql('member');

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

/** True when a SQL fragment is unsafe for TypeORM QueryBuilder (`::type` casts). */
export function sqlHasTypeOrmUnsafeCast(sql: string): boolean {
  return /::[A-Za-z_]/.test(sql);
}
