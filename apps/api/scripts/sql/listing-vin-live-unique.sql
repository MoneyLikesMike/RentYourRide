-- A deleted listing (not active and not published) must not keep its VIN reserved.
-- Drop every full unique constraint/index on listings.vin, then keep one partial index.

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT c.conname
    FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (c.conkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'listings'
      AND c.contype = 'u'
      AND a.attname = 'vin'
  LOOP
    EXECUTE format('ALTER TABLE listings DROP CONSTRAINT %I', r.conname);
  END LOOP;

  FOR r IN
    SELECT ic.relname AS index_name
    FROM pg_index i
    JOIN pg_class t ON t.oid = i.indrelid
    JOIN pg_class ic ON ic.oid = i.indexrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY (i.indkey)
    WHERE n.nspname = 'public'
      AND t.relname = 'listings'
      AND i.indisunique
      AND a.attname = 'vin'
      AND ic.relname <> 'listings_vin_live_uidx'
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS %I', r.index_name);
  END LOOP;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS listings_vin_live_uidx
  ON listings (vin)
  WHERE vin IS NOT NULL AND (active IS TRUE OR published IS TRUE);
