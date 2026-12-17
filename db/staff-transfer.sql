-- Staff transfer: the branches of a business, and who was shifted where.
-- Safe to run more than once; only adds new tables and one "Main branch" for each business.
-- A person's branch is worked out from their shifts (lib/branches.ts). No shifts = Main branch.
CREATE TABLE IF NOT EXISTS branches (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL,
  is_main     boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS branches_name_uq ON branches (business_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS branches_main_uq ON branches (business_id) WHERE is_main;
CREATE TABLE IF NOT EXISTS staff_transfers (
  id              bigserial PRIMARY KEY,
  business_id     bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id        bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  from_branch_id  bigint NOT NULL REFERENCES branches(id),
  to_branch_id    bigint NOT NULL REFERENCES branches(id),
  starts_on       date NOT NULL,
  ends_on         date,                            -- last day at the other branch; empty = permanent
  reason          text NOT NULL DEFAULT '',
  created_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  created_by_name text NOT NULL DEFAULT '',
  created_by_role text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  closed_at       timestamptz,                     -- ended early, or cancelled before it started
  closed_by_name  text NOT NULL DEFAULT '',
  CHECK (from_branch_id <> to_branch_id),
  CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX IF NOT EXISTS staff_transfers_staff_idx ON staff_transfers (staff_id, starts_on DESC);
CREATE INDEX IF NOT EXISTS staff_transfers_biz_idx ON staff_transfers (business_id, created_at DESC);
INSERT INTO branches (business_id, name, is_main) SELECT id, 'Main branch', true FROM businesses ON CONFLICT DO NOTHING;
