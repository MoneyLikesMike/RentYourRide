-- Terms acceptance recorded when a host finishes the payout form.
-- The IP is the server request IP. Stripe still holds the acceptance on the account.

ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_tos_accepted_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS stripe_tos_ip varchar(64);
