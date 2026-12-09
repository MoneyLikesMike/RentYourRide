CREATE TABLE IF NOT EXISTS stripe_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id varchar(255) NOT NULL,
  type varchar(128) NOT NULL,
  account_id varchar(128) NULL,
  amount_cents integer NULL,
  status varchar(64) NULL,
  payload jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS stripe_events_stripe_event_id_uidx
  ON stripe_events (stripe_event_id);
CREATE INDEX IF NOT EXISTS stripe_events_account_id_idx ON stripe_events (account_id);
CREATE INDEX IF NOT EXISTS stripe_events_created_at_idx ON stripe_events (created_at DESC);

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS license_verification_updated_at timestamptz NULL;
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS license_decline_reason varchar(512) NULL;

INSERT INTO migrations (timestamp, name)
SELECT 1765300000000, 'StripeEventsAndLicenseUpdatedAt1765300000000'
WHERE NOT EXISTS (
  SELECT 1 FROM migrations WHERE name = 'StripeEventsAndLicenseUpdatedAt1765300000000'
);
