-- Hosting settings for Section 4.
-- Every new column is nullable with no default and no backfill.
-- Null means the listing keeps today's behaviour.
-- Defaults (24h, 30 min notice, 2h between trips, smart pricing on)
-- are written by the API only when a listing is created in the new flow
-- or the host saves step 4 / step 6.

ALTER TABLE listings ADD COLUMN IF NOT EXISTS smart_pricing jsonb;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS daily_prices jsonb;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS hours jsonb;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS notice_minutes integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS turnover_minutes integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS min_trip_days integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS max_trip_days integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS delivery_radius_km integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS delivery_enabled boolean;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS check_in_instructions text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS check_out_instructions text;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS video jsonb;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS snoozed_until timestamptz;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS draft_step integer;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS instant_book_terms_accepted_at timestamptz;
ALTER TABLE listings ADD COLUMN IF NOT EXISTS instant_book_terms_version varchar(32);

CREATE TABLE IF NOT EXISTS listing_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  day date NOT NULL,
  count integer NOT NULL DEFAULT 0,
  UNIQUE (listing_id, day)
);
