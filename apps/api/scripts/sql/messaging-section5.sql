-- Section 5 messages: archive/mute, blocks, auto-message dedupe, search index.
ALTER TABLE conversations
  ADD COLUMN IF NOT EXISTS guest_archived_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS host_archived_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS guest_muted_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS host_muted_at timestamptz NULL;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS host_messaging_settings jsonb NULL;

CREATE TABLE IF NOT EXISTS user_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_user_id, blocked_user_id)
);

CREATE TABLE IF NOT EXISTS auto_message_sends (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL,
  kind varchar(32) NOT NULL,
  conversation_id uuid NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, kind)
);

CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS messages_text_trgm_idx ON messages USING gin (text gin_trgm_ops);
CREATE INDEX IF NOT EXISTS messages_type_created_idx ON messages (type, created_at DESC);
