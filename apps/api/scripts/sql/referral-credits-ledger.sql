-- Referral attribution + travel credit ledger (RYR referral credits).

ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by_user_id uuid;
ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_applied_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_users_referred_by ON users (referred_by_user_id);

CREATE TABLE IF NOT EXISTS credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount numeric(12, 2) NOT NULL,
  reason varchar(64) NOT NULL,
  booking_id uuid NULL REFERENCES bookings(id) ON DELETE SET NULL,
  friend_user_id uuid NULL REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_ledger_user_id ON credit_ledger (user_id);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_booking_id ON credit_ledger (booking_id);
CREATE INDEX IF NOT EXISTS idx_credit_ledger_friend ON credit_ledger (user_id, friend_user_id, reason);