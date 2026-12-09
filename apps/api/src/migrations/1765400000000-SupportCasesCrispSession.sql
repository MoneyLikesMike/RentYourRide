ALTER TABLE support_cases
  ADD COLUMN IF NOT EXISTS crisp_session_id varchar(64) NULL;

CREATE INDEX IF NOT EXISTS support_cases_crisp_session_id_idx
  ON support_cases (crisp_session_id)
  WHERE crisp_session_id IS NOT NULL;

INSERT INTO migrations (timestamp, name)
SELECT 1765400000000, 'SupportCasesCrispSession'
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'SupportCasesCrispSession');
