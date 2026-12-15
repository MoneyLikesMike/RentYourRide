ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone_otp_attempts integer NOT NULL DEFAULT 0;

ALTER TABLE email_verification_tokens
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0;

INSERT INTO migrations (timestamp, name)
SELECT 1765500000000, 'OtpAttempts'
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'OtpAttempts');
