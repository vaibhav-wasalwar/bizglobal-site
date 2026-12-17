-- Random tokens for public links (QR menu, table QR codes, feedback page). Only adds columns; every existing and new row gets its own token.
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS link_token text NOT NULL DEFAULT left(replace(gen_random_uuid()::text, '-', ''), 20);
ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS link_token text NOT NULL DEFAULT left(replace(gen_random_uuid()::text, '-', ''), 20);
CREATE UNIQUE INDEX IF NOT EXISTS businesses_link_token_uq ON businesses (link_token);
CREATE UNIQUE INDEX IF NOT EXISTS dining_tables_link_token_uq ON dining_tables (link_token);
