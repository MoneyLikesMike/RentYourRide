-- Assisted-bookings left an older admin_audit_log (staff_user_id / entity_*).
-- Preserve it, then create the A1 staff-action audit table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'admin_audit_log' AND column_name = 'staff_user_id'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_name = 'assisted_admin_audit_log'
  ) THEN
    ALTER TABLE admin_audit_log RENAME TO assisted_admin_audit_log;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL,
  action varchar(64) NOT NULL,
  target_type varchar(32) NOT NULL,
  target_id uuid NULL,
  before_json jsonb NULL,
  after_json jsonb NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_log_target_id ON admin_audit_log (target_id);
CREATE INDEX IF NOT EXISTS idx_admin_audit_log_admin_user_id ON admin_audit_log (admin_user_id);

INSERT INTO migrations (timestamp, name)
SELECT 1765257600000, 'AdminAuditLog1765257600000'
WHERE NOT EXISTS (
  SELECT 1 FROM migrations WHERE name = 'AdminAuditLog1765257600000'
);
