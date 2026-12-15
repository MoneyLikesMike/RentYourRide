ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_undeliverable boolean NOT NULL DEFAULT false;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_undeliverable_at timestamptz NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email_undeliverable_reason varchar(32) NULL;

INSERT INTO migrations (timestamp, name)
SELECT 1765800000000, 'EmailUndeliverable'
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'EmailUndeliverable');
