ALTER TABLE users
  ADD COLUMN IF NOT EXISTS host_service_fee_rate numeric(5,4) NULL;

INSERT INTO migrations (timestamp, name)
SELECT 1765801000000, 'HostServiceFeeRate'
WHERE NOT EXISTS (SELECT 1 FROM migrations WHERE name = 'HostServiceFeeRate');
