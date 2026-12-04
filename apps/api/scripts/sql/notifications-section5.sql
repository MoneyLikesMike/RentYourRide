-- Section 5 notifications: route_data on in-app inbox rows.
ALTER TABLE in_app_notifications
  ADD COLUMN IF NOT EXISTS route_data jsonb NULL;

CREATE INDEX IF NOT EXISTS idx_in_app_notifications_user_unread
  ON in_app_notifications (user_id)
  WHERE read_at IS NULL;
