-- Store managers: what each login can open, and the owner's activity log.
-- Safe to run more than once; only adds new tables.
CREATE TABLE IF NOT EXISTS user_modules (
  user_id     bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module      text NOT NULL,                       -- keys in lib/access.ts; no row = the starting level there
  level       text NOT NULL CHECK (level IN ('none', 'view', 'full')),
  updated_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, module)
);
CREATE TABLE IF NOT EXISTS business_activity (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id     bigint REFERENCES users(id) ON DELETE SET NULL,
  user_name   text NOT NULL DEFAULT '',
  user_role   text NOT NULL DEFAULT '',
  module      text NOT NULL DEFAULT '',
  action      text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_activity_biz_idx ON business_activity (business_id, created_at DESC);
