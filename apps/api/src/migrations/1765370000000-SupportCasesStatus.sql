ALTER TABLE support_cases
  ADD COLUMN IF NOT EXISTS status varchar(32) NOT NULL DEFAULT 'new';
ALTER TABLE support_cases
  ADD COLUMN IF NOT EXISTS handled_at timestamptz NULL;
ALTER TABLE support_cases
  ADD COLUMN IF NOT EXISTS handled_by_user_id uuid NULL;
ALTER TABLE support_cases
  ADD COLUMN IF NOT EXISTS admin_note text NULL;

CREATE INDEX IF NOT EXISTS support_cases_status_idx ON support_cases (status);
CREATE INDEX IF NOT EXISTS support_cases_created_at_idx ON support_cases (created_at DESC);

INSERT INTO migrations (timestamp, name)
SELECT 1765370000000, 'SupportCasesStatus1765370000000'
WHERE NOT EXISTS (
  SELECT 1 FROM migrations WHERE name = 'SupportCasesStatus1765370000000'
);
