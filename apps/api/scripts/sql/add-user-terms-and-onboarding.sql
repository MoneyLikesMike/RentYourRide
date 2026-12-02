-- Terms acceptance and finished sign-up.
-- Bedev also adds these columns when the API starts (TypeORM synchronize).
-- The API backfills existing accounts once, so people who already joined
-- are not asked to accept the terms or verify their phone again.

ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;

CREATE TABLE IF NOT EXISTS schema_patches (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
