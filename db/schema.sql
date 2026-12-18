-- BizGlobal schema for Neon (Postgres). Safe to run more than once.

CREATE TABLE IF NOT EXISTS plans (
  id                serial PRIMARY KEY,
  slug              text UNIQUE NOT NULL,
  name              text NOT NULL,
  tagline           text NOT NULL DEFAULT '',
  price_monthly     integer NOT NULL,
  price_yearly      integer NOT NULL,
  bought_separately integer NOT NULL DEFAULT 0,
  popular           boolean NOT NULL DEFAULT false,
  includes          text[] NOT NULL DEFAULT '{}',
  features          text[] NOT NULL DEFAULT '{}',
  sort              integer NOT NULL DEFAULT 0,
  active            boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS addons (
  id            serial PRIMARY KEY,
  slug          text UNIQUE NOT NULL,
  icon          text NOT NULL DEFAULT '',
  name          text NOT NULL,
  description   text NOT NULL DEFAULT '',
  price_monthly integer NOT NULL,
  sort          integer NOT NULL DEFAULT 0,
  active        boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS demo_requests (
  id             bigserial PRIMARY KEY,
  product        text NOT NULL,
  preferred_date date NOT NULL,
  preferred_time text NOT NULL,
  business_name  text NOT NULL,
  name           text NOT NULL,
  whatsapp       text NOT NULL,
  city           text NOT NULL DEFAULT '',
  format         text NOT NULL,
  status         text NOT NULL DEFAULT 'new',
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS leads (
  id         bigserial PRIMARY KEY,
  name       text NOT NULL,
  phone      text NOT NULL,
  business   text NOT NULL DEFAULT '',
  message    text NOT NULL DEFAULT '',
  source     text NOT NULL DEFAULT 'website',
  status     text NOT NULL DEFAULT 'new',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS demo_requests_created_idx ON demo_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS leads_created_idx ON leads (created_at DESC);

-- ── Accounts ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS businesses (
  id         bigserial PRIMARY KEY,
  name       text NOT NULL,
  city       text NOT NULL DEFAULT '',
  phone      text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- kind: 'business' (owner or staff of a business), 'team' (BizGlobal staff), 'customer'
CREATE TABLE IF NOT EXISTS users (
  id            bigserial PRIMARY KEY,
  kind          text NOT NULL CHECK (kind IN ('business', 'team', 'customer')),
  role          text NOT NULL DEFAULT 'member',  -- business: owner/staff, team: member/manager
  name          text NOT NULL DEFAULT '',
  email         text,
  phone         text,                            -- digits only, with country code e.g. 919876543210
  password_hash text,
  business_id   bigint REFERENCES businesses(id) ON DELETE CASCADE,
  active        boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_login_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS users_kind_email_uq ON users (kind, lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS users_kind_phone_uq ON users (kind, phone) WHERE phone IS NOT NULL AND kind <> 'business';
CREATE INDEX IF NOT EXISTS users_phone_idx ON users (phone);

CREATE TABLE IF NOT EXISTS invites (
  code        text PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL DEFAULT now() + interval '14 days',
  used_by     bigint REFERENCES users(id) ON DELETE SET NULL,
  used_at     timestamptz
);

CREATE TABLE IF NOT EXISTS otp_codes (
  id          bigserial PRIMARY KEY,
  phone       text NOT NULL,
  kind        text NOT NULL,
  code_hash   text NOT NULL,
  attempts    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  consumed_at timestamptz
);
CREATE INDEX IF NOT EXISTS otp_codes_phone_idx ON otp_codes (phone, kind, created_at DESC);

CREATE TABLE IF NOT EXISTS password_resets (
  token_hash text PRIMARY KEY,
  user_id    bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  used_at    timestamptz
);

-- ── Business app: customers, visits, loyalty, feedback, coupons ──
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS google_review_url text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS stamps_needed integer NOT NULL DEFAULT 0;   -- 0 = loyalty card not set up
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS reward_text text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS reward_value integer NOT NULL DEFAULT 0;   -- ₹ value of one reward
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS feedback_slug text;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS setup_qr_printed boolean NOT NULL DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS review_whatsapp text NOT NULL DEFAULT '';  -- 1-3 star ratings open a WhatsApp chat with this number (digits with country code)
CREATE UNIQUE INDEX IF NOT EXISTS businesses_feedback_slug_uq ON businesses (feedback_slug) WHERE feedback_slug IS NOT NULL;

CREATE TABLE IF NOT EXISTS customers (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  phone       text NOT NULL,
  name        text NOT NULL DEFAULT '',
  birthday    date,
  stamps      integer NOT NULL DEFAULT 0,   -- current stamps on the loyalty card
  rewards     integer NOT NULL DEFAULT 0,   -- rewards redeemed so far
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, phone)
);

CREATE TABLE IF NOT EXISTS visits (
  id              bigserial PRIMARY KEY,
  business_id     bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id     bigint REFERENCES customers(id) ON DELETE SET NULL,
  amount          integer NOT NULL DEFAULT 0,
  stamps_added    integer NOT NULL DEFAULT 0,
  reward_redeemed boolean NOT NULL DEFAULT false,
  discount        integer NOT NULL DEFAULT 0,
  coupon_code     text,
  note            text NOT NULL DEFAULT '',
  created_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS visits_biz_time_idx ON visits (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS feedback (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id bigint REFERENCES customers(id) ON DELETE SET NULL,
  rating      integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment     text NOT NULL DEFAULT '',
  name        text NOT NULL DEFAULT '',
  phone       text NOT NULL DEFAULT '',
  resolved    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS feedback_biz_time_idx ON feedback (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS coupons (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  code        text NOT NULL,
  description text NOT NULL DEFAULT '',
  kind        text NOT NULL DEFAULT 'flat' CHECK (kind IN ('flat', 'percent')),
  value       integer NOT NULL CHECK (value > 0),
  expires_on  date,
  active      boolean NOT NULL DEFAULT true,
  uses        integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, code)
);

-- ===== Business modules: POS, orders, QR menu, staff, salary, accounts, WhatsApp, Google, SEO =====
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS gstin text NOT NULL DEFAULT '';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS gst_inclusive boolean NOT NULL DEFAULT true;  -- menu prices include GST

ALTER TABLE coupons ADD COLUMN IF NOT EXISTS min_bill integer NOT NULL DEFAULT 0;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_discount integer NOT NULL DEFAULT 0;   -- 0 = no cap
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS max_uses integer NOT NULL DEFAULT 0;       -- 0 = unlimited

CREATE TABLE IF NOT EXISTS menu_categories (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL,
  sort        integer NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS menu_items (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  category_id bigint REFERENCES menu_categories(id) ON DELETE SET NULL,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  price       numeric(10,2) NOT NULL DEFAULT 0,
  gst_rate    numeric(5,2) NOT NULL DEFAULT 5,
  veg         boolean NOT NULL DEFAULT true,
  available   boolean NOT NULL DEFAULT true,
  on_menu     boolean NOT NULL DEFAULT true,
  stock       numeric(10,2),             -- NULL = don't track
  sort        integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS menu_items_biz_idx ON menu_items (business_id);
-- QR menu extras (photos, bestseller, egg, guest menu settings)
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '';
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS bestseller boolean NOT NULL DEFAULT false;
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS egg boolean NOT NULL DEFAULT false;      -- veg=false + egg=true = "Egg"
-- Dish details on the guest menu
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS spice smallint NOT NULL DEFAULT 0;        -- 0 not spicy, 1 mild, 2 medium, 3 very spicy
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS jain text NOT NULL DEFAULT '';            -- yes | option (on request) | no | '' = not set
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS ingredients text NOT NULL DEFAULT '';
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS info_checked boolean NOT NULL DEFAULT true; -- false = details were suggested, staff haven't checked them yet
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS menu_ordering boolean NOT NULL DEFAULT true;  -- guests can order from the table
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS menu_show_prices boolean NOT NULL DEFAULT true;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS menu_footer text NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS dining_tables (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL,
  UNIQUE (business_id, name)
);
CREATE TABLE IF NOT EXISTS bills (
  id            bigserial PRIMARY KEY,
  business_id   bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  bill_no       integer NOT NULL,
  customer_id   bigint REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT '',
  phone         text NOT NULL DEFAULT '',
  table_name    text NOT NULL DEFAULT '',
  subtotal      numeric(12,2) NOT NULL DEFAULT 0,
  discount      numeric(12,2) NOT NULL DEFAULT 0,
  taxable       numeric(12,2) NOT NULL DEFAULT 0,
  gst           numeric(12,2) NOT NULL DEFAULT 0,
  total         numeric(12,2) NOT NULL DEFAULT 0,
  payment_mode  text NOT NULL DEFAULT 'cash' CHECK (payment_mode IN ('cash','upi','card','other')),
  coupon_code   text,
  status        text NOT NULL DEFAULT 'paid' CHECK (status IN ('paid','cancelled')),
  created_by    bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, bill_no)
);
CREATE INDEX IF NOT EXISTS bills_biz_time_idx ON bills (business_id, created_at DESC);
CREATE TABLE IF NOT EXISTS bill_items (
  id       bigserial PRIMARY KEY,
  bill_id  bigint NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  item_id  bigint REFERENCES menu_items(id) ON DELETE SET NULL,
  name     text NOT NULL,
  price    numeric(10,2) NOT NULL,
  qty      numeric(10,2) NOT NULL,
  gst_rate numeric(5,2) NOT NULL DEFAULT 0
);
ALTER TABLE visits ADD COLUMN IF NOT EXISTS bill_id bigint REFERENCES bills(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS orders (
  id            bigserial PRIMARY KEY,
  business_id   bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  table_name    text NOT NULL DEFAULT '',
  customer_name text NOT NULL DEFAULT '',
  phone         text NOT NULL DEFAULT '',
  note          text NOT NULL DEFAULT '',
  source        text NOT NULL DEFAULT 'pos' CHECK (source IN ('qr','pos')),
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new','preparing','ready','served','cancelled','billed')),
  total         numeric(12,2) NOT NULL DEFAULT 0,
  bill_id       bigint REFERENCES bills(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS orders_biz_idx ON orders (business_id, status, created_at DESC);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS bill_group text;          -- QR orders with the same value go on one bill
ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS lock_phone text;   -- staff let this number order on an occupied table ("Change number")
ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS lock_at timestamptz;
CREATE TABLE IF NOT EXISTS order_items (
  id       bigserial PRIMARY KEY,
  order_id bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  item_id  bigint REFERENCES menu_items(id) ON DELETE SET NULL,
  name     text NOT NULL,
  price    numeric(10,2) NOT NULL,
  qty      integer NOT NULL
);

CREATE TABLE IF NOT EXISTS staff (
  id             bigserial PRIMARY KEY,
  business_id    bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name           text NOT NULL,
  phone          text NOT NULL DEFAULT '',
  role           text NOT NULL DEFAULT '',
  monthly_salary integer NOT NULL DEFAULT 0,
  active         boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS attendance (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  date        date NOT NULL,
  status      text NOT NULL CHECK (status IN ('present','absent','half','leave')),
  check_in    text,
  UNIQUE (staff_id, date)
);
CREATE TABLE IF NOT EXISTS salary_advances (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  month       text NOT NULL,             -- YYYY-MM
  amount      integer NOT NULL CHECK (amount > 0),
  note        text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS salary_payments (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  month       text NOT NULL,
  gross       integer NOT NULL DEFAULT 0,
  bonus       integer NOT NULL DEFAULT 0,
  deductions  integer NOT NULL DEFAULT 0,
  advances    integer NOT NULL DEFAULT 0,
  amount      integer NOT NULL DEFAULT 0,
  mode        text NOT NULL DEFAULT 'cash',
  paid_on     date NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (staff_id, month)
);
CREATE TABLE IF NOT EXISTS expenses (
  id           bigserial PRIMARY KEY,
  business_id  bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  date         date NOT NULL,
  category     text NOT NULL,
  vendor       text NOT NULL DEFAULT '',
  amount       numeric(12,2) NOT NULL CHECK (amount > 0),
  gst_amount   numeric(12,2) NOT NULL DEFAULT 0,
  payment_mode text NOT NULL DEFAULT 'cash',
  note         text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS expenses_biz_date_idx ON expenses (business_id, date);

CREATE TABLE IF NOT EXISTS wa_settings (
  business_id     bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  phone_number_id text NOT NULL DEFAULT '',
  access_token    text,
  waba_id         text NOT NULL DEFAULT '',
  auto_birthday   bigint,   -- template id, NULL = off
  auto_lapsed     bigint,
  auto_thanks     bigint
);
CREATE TABLE IF NOT EXISTS wa_templates (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  title       text NOT NULL,
  meta_name   text NOT NULL DEFAULT '',
  language    text NOT NULL DEFAULT 'en',
  body        text NOT NULL
);
CREATE TABLE IF NOT EXISTS broadcasts (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  template_id bigint REFERENCES wa_templates(id) ON DELETE SET NULL,
  audience    text NOT NULL,
  body        text NOT NULL,
  total       integer NOT NULL DEFAULT 0,
  sent        integer NOT NULL DEFAULT 0,
  failed      integer NOT NULL DEFAULT 0,
  mode        text NOT NULL DEFAULT 'links',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS wa_messages (
  id           bigserial PRIMARY KEY,
  business_id  bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  broadcast_id bigint REFERENCES broadcasts(id) ON DELETE CASCADE,
  customer_id  bigint REFERENCES customers(id) ON DELETE SET NULL,
  phone        text NOT NULL,
  body         text NOT NULL,
  kind         text NOT NULL DEFAULT 'broadcast',
  status       text NOT NULL DEFAULT 'opened',
  error        text,
  meta_id      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS google_settings (
  business_id bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  auto_reply  boolean NOT NULL DEFAULT false,
  reply_5     text NOT NULL DEFAULT 'Thank you so much, {name}! We''re delighted you had a great time. See you again soon!',
  reply_4     text NOT NULL DEFAULT 'Thanks a lot, {name}! We''re glad you enjoyed it, and we''ll work to make your next visit a 5-star one.',
  reply_3     text NOT NULL DEFAULT 'Thank you for the feedback, {name}. We''d like to do better, so please tell us what we could improve.',
  reply_low   text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS google_reviews (
  id           bigserial PRIMARY KEY,
  business_id  bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  reviewer     text NOT NULL DEFAULT '',
  rating       integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      text NOT NULL DEFAULT '',
  reply        text NOT NULL DEFAULT '',
  reply_source text,          -- manual / auto / google
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS keywords (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  keyword     text NOT NULL,
  UNIQUE (business_id, keyword)
);
CREATE TABLE IF NOT EXISTS seo_content (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('google_post','faq','description')),
  title       text NOT NULL DEFAULT '',
  body        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Alerts > My reminders (the owner's own to-dos)
CREATE TABLE IF NOT EXISTS reminders (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  text        text NOT NULL,
  due_on      date NOT NULL,
  done        boolean NOT NULL DEFAULT false,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS reminders_biz_due_idx ON reminders (business_id, done, due_on);

-- ===== Grow section upgrade (2026-12-09) =====
-- Offers & coupons: name shown to staff, who can use it, one use per customer, show in customers' app
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS for_whom text NOT NULL DEFAULT 'everyone';   -- everyone / first_visit / birthday / regulars
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS once_per_customer boolean NOT NULL DEFAULT false;
ALTER TABLE coupons ADD COLUMN IF NOT EXISTS show_in_app boolean NOT NULL DEFAULT true;
-- Coupons that automatic WhatsApp messages hand out as {{2}}
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS birthday_coupon_id bigint;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS winback_coupon_id bigint;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS welcome_coupon_id bigint;

-- Loyalty card: stamps or points, on/off, minimum bill, card colour
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS loyalty_active boolean;
UPDATE businesses SET loyalty_active = (stamps_needed > 0) WHERE loyalty_active IS NULL;
ALTER TABLE businesses ALTER COLUMN loyalty_active SET DEFAULT false;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS loyalty_mode text NOT NULL DEFAULT 'stamps';   -- stamps / points
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS stamp_min_bill integer NOT NULL DEFAULT 0;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS points_per_100 numeric NOT NULL DEFAULT 5;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS point_value numeric NOT NULL DEFAULT 1;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS card_theme text NOT NULL DEFAULT 'amber';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS points integer NOT NULL DEFAULT 0;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS points_earned integer NOT NULL DEFAULT 0;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS points_redeemed integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS loyalty_adjustments (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id bigint NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  stamps      integer NOT NULL DEFAULT 0,
  points      integer NOT NULL DEFAULT 0,
  note        text NOT NULL DEFAULT '',
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Google Business Profile connection (used only when GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are set)
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS refresh_token text;
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS account_name text NOT NULL DEFAULT '';
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS location_name text NOT NULL DEFAULT '';
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS location_title text NOT NULL DEFAULT '';
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS last_sync timestamptz;
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS last_error text NOT NULL DEFAULT '';
ALTER TABLE google_reviews ADD COLUMN IF NOT EXISTS review_id text;
ALTER TABLE google_reviews ADD COLUMN IF NOT EXISTS review_time timestamptz;
ALTER TABLE google_reviews ADD COLUMN IF NOT EXISTS reply_time timestamptz;
ALTER TABLE google_reviews ADD COLUMN IF NOT EXISTS posted boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS google_reviews_rid_idx ON google_reviews (business_id, review_id) WHERE review_id IS NOT NULL;
-- Google auto-reply with AI (2026-12-14): reply_style ai = Gemini writes each reply, template = the owner's templates.
-- auto_low: also post 1–2★ replies without the owner checking (otherwise they're saved as drafts).
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS reply_style text NOT NULL DEFAULT 'ai';
ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS auto_low boolean;
UPDATE google_settings SET auto_low = (reply_low <> '') WHERE auto_low IS NULL;  -- a 1–2★ template used to mean "post it"
ALTER TABLE google_settings ALTER COLUMN auto_low SET DEFAULT false;
ALTER TABLE google_settings ALTER COLUMN auto_low SET NOT NULL;

-- ===== BizGlobal team panel · module 1: roles, permissions, login security, audit log (2026-12-11) =====
-- Team roles: admin (super admin) / manager / sales / support. Old "member" logins become "sales".
UPDATE users SET role = 'sales' WHERE kind = 'team' AND role = 'member';
ALTER TABLE users ADD COLUMN IF NOT EXISTS manager_id bigint REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS failed_logins integer NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 1;  -- +1 signs the user out everywhere

-- Permission matrix the super admin can edit. Missing rows fall back to the defaults in lib/team.ts.
CREATE TABLE IF NOT EXISTS role_permissions (
  role       text NOT NULL,
  action     text NOT NULL,
  level      text NOT NULL,      -- modules: full / all / own / view / none · sensitive actions: yes / no
  updated_by bigint REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (role, action)
);

-- Who did what, and when. Rows are only ever added.
CREATE TABLE IF NOT EXISTS audit_log (
  id         bigserial PRIMARY KEY,
  actor_id   bigint REFERENCES users(id) ON DELETE SET NULL,
  actor_name text NOT NULL DEFAULT '',
  actor_role text NOT NULL DEFAULT '',
  category   text NOT NULL DEFAULT 'other',   -- security / team / modules / payments / login_as / other
  action     text NOT NULL,
  target     text NOT NULL DEFAULT '',
  details    text NOT NULL DEFAULT '',
  meta       jsonb NOT NULL DEFAULT '{}',
  ip         text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_actor_idx ON audit_log (actor_id, created_at DESC);

-- ===== BizGlobal team panel · module 2: data monitoring =====
-- One row per business per day (India time), written by the daily cron for the day before.
-- Live numbers on /team come straight from bills/visits/etc.; this table keeps cheap history.
CREATE TABLE IF NOT EXISTS business_daily_stats (
  business_id   bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day           date NOT NULL,
  bills         integer NOT NULL DEFAULT 0,
  revenue       numeric(14,2) NOT NULL DEFAULT 0,
  orders        integer NOT NULL DEFAULT 0,
  qr_orders     integer NOT NULL DEFAULT 0,
  visits        integer NOT NULL DEFAULT 0,
  new_customers integer NOT NULL DEFAULT 0,
  feedback      integer NOT NULL DEFAULT 0,
  low_ratings   integer NOT NULL DEFAULT 0,
  wa_sent       integer NOT NULL DEFAULT 0,
  wa_failed     integer NOT NULL DEFAULT 0,
  active        boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, day)
);
CREATE INDEX IF NOT EXISTS business_daily_stats_day_idx ON business_daily_stats (day);
CREATE INDEX IF NOT EXISTS orders_biz_time_idx ON orders (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS wa_messages_biz_time_idx ON wa_messages (business_id, created_at DESC);

-- ===== BizGlobal team panel · module 3: businesses + module switches =====
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';   -- trial / active / paused / cancelled
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS plan_id integer REFERENCES plans(id) ON DELETE SET NULL;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS trial_ends_on date;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS account_manager_id bigint REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS sold_by bigint REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS team_notes text NOT NULL DEFAULT '';
-- Per-business module switches. No row = module is on. A row with enabled = false hides it from that business.
CREATE TABLE IF NOT EXISTS business_modules (
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  module      text NOT NULL,
  enabled     boolean NOT NULL DEFAULT true,
  updated_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, module)
);

-- ===== BizGlobal team panel · module 4: leads =====
ALTER TABLE leads ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'new';   -- new / contacted / demo / proposal / won / lost
ALTER TABLE leads ADD COLUMN IF NOT EXISTS city text NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS email text NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS assigned_to bigint REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS next_follow_up timestamptz;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS plan_id integer REFERENCES plans(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS value integer NOT NULL DEFAULT 0;     -- expected ₹ per month
ALTER TABLE leads ADD COLUMN IF NOT EXISTS lost_reason text NOT NULL DEFAULT '';
ALTER TABLE leads ADD COLUMN IF NOT EXISTS business_id bigint REFERENCES businesses(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS demo_id bigint REFERENCES demo_requests(id) ON DELETE SET NULL;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE demo_requests ADD COLUMN IF NOT EXISTS lead_id bigint REFERENCES leads(id) ON DELETE SET NULL;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS lead_id bigint REFERENCES leads(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS leads_stage_idx ON leads (stage, next_follow_up);
CREATE INDEX IF NOT EXISTS leads_assigned_idx ON leads (assigned_to, stage);
CREATE TABLE IF NOT EXISTS lead_activities (
  id         bigserial PRIMARY KEY,
  lead_id    bigint NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  actor_id   bigint REFERENCES users(id) ON DELETE SET NULL,
  actor_name text NOT NULL DEFAULT '',
  kind       text NOT NULL DEFAULT 'note',   -- note / call / whatsapp / meeting / stage / assign / system
  body       text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lead_activities_lead_idx ON lead_activities (lead_id, created_at DESC);
-- Every demo booking is also a lead (one-time catch-up for bookings made before module 4).
WITH ins AS (
  INSERT INTO leads (name, phone, business, city, source, stage, demo_id, next_follow_up, message, created_at)
  SELECT d.name, d.whatsapp, d.business_name, d.city, 'demo', 'demo', d.id, d.preferred_date::timestamp AT TIME ZONE 'Asia/Kolkata',
         'Demo: ' || d.product || ' · ' || d.format || ' · ' || d.preferred_date || ' ' || d.preferred_time, d.created_at
  FROM demo_requests d
  WHERE d.lead_id IS NULL AND NOT EXISTS (SELECT 1 FROM leads l WHERE l.demo_id = d.id)
  RETURNING id, demo_id
)
UPDATE demo_requests d SET lead_id = ins.id FROM ins WHERE d.id = ins.demo_id;

-- ===== BizGlobal team panel · module 5: plans & payments, support tickets =====
-- One row per business once the team records its first payment: the plan it pays for and how long it is paid up to.
CREATE TABLE IF NOT EXISTS subscriptions (
  business_id  bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  plan_id      integer REFERENCES plans(id) ON DELETE SET NULL,
  cycle        text NOT NULL DEFAULT 'monthly',   -- monthly / yearly
  price        integer NOT NULL DEFAULT 0,        -- ₹ per cycle actually charged (after discount)
  period_start date,
  period_end   date,                              -- paid up to and including this day
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE SEQUENCE IF NOT EXISTS payment_receipt_seq;
CREATE TABLE IF NOT EXISTS payments (
  id               bigserial PRIMARY KEY,
  receipt_no       text UNIQUE NOT NULL DEFAULT ('BG-R-' || lpad(nextval('payment_receipt_seq')::text, 4, '0')),
  business_id      bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  plan_id          integer REFERENCES plans(id) ON DELETE SET NULL,
  cycle            text NOT NULL DEFAULT 'monthly',
  list_price       integer NOT NULL DEFAULT 0,
  discount         integer NOT NULL DEFAULT 0,
  amount           integer NOT NULL,               -- ₹ received
  mode             text NOT NULL DEFAULT 'upi',    -- upi / cash / bank / cheque / other
  reference        text NOT NULL DEFAULT '',
  paid_on          date NOT NULL,
  period_start     date NOT NULL,
  period_end       date NOT NULL,
  note             text NOT NULL DEFAULT '',
  recorded_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  recorded_by_name text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'recorded', -- recorded / void (never deleted)
  void_reason      text NOT NULL DEFAULT '',
  voided_by_name   text NOT NULL DEFAULT '',
  voided_at        timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_biz_idx ON payments (business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_paid_idx ON payments (paid_on);

CREATE SEQUENCE IF NOT EXISTS ticket_no_seq;
CREATE TABLE IF NOT EXISTS tickets (
  id             bigserial PRIMARY KEY,
  number         text UNIQUE NOT NULL DEFAULT ('T-' || lpad(nextval('ticket_no_seq')::text, 4, '0')),
  business_id    bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  raised_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  raised_by_name text NOT NULL DEFAULT '',
  source         text NOT NULL DEFAULT 'business',  -- business (Help page) / team (logged after a call)
  category       text NOT NULL DEFAULT 'other',
  subject        text NOT NULL,
  priority       text NOT NULL DEFAULT 'normal',    -- urgent / normal / low
  status         text NOT NULL DEFAULT 'open',      -- open / in_progress / waiting / solved
  assigned_to    bigint REFERENCES users(id) ON DELETE SET NULL,
  last_from      text NOT NULL DEFAULT 'business',  -- who wrote last: business / team
  reply_due_at   timestamptz,                       -- when the team should answer the business's last message
  first_reply_at timestamptz,
  solved_at      timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS tickets_status_idx ON tickets (status, updated_at DESC);
CREATE INDEX IF NOT EXISTS tickets_biz_idx ON tickets (business_id, created_at DESC);
CREATE TABLE IF NOT EXISTS ticket_messages (
  id          bigserial PRIMARY KEY,
  ticket_id   bigint NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
  author_kind text NOT NULL,                        -- business / team
  author_id   bigint REFERENCES users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT '',
  body        text NOT NULL,
  internal    boolean NOT NULL DEFAULT false,       -- team-only note, never shown to the business
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ticket_messages_ticket_idx ON ticket_messages (ticket_id, created_at);
-- QR standee design (logo + brand colours + tagline + call-to-action), one row per business
CREATE TABLE IF NOT EXISTS qr_standee (
  business_id bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  settings    jsonb NOT NULL DEFAULT '{}'::jsonb,  -- primary, accent, plate, auto, show_name, tagline, cta_menu, cta_review, menu_logo
  logo        text NOT NULL DEFAULT '',            -- small PNG/WebP data URL, resized in the browser
  updated_at  timestamptz NOT NULL DEFAULT now()
);

-- ===== Staff profiles: joining date, salary history, required documents =====
ALTER TABLE staff ADD COLUMN IF NOT EXISTS joined_on date;
ALTER TABLE staff ADD COLUMN IF NOT EXISTS left_on date;
ALTER TABLE users ADD COLUMN IF NOT EXISTS staff_private boolean NOT NULL DEFAULT false; -- the owner lets this login see staff salaries and documents

CREATE TABLE IF NOT EXISTS staff_salary_history (
  id              bigserial PRIMARY KEY,
  business_id     bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id        bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  monthly_salary  integer NOT NULL CHECK (monthly_salary >= 0),
  effective_from  date NOT NULL,
  reason          text NOT NULL DEFAULT '',
  changed_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  changed_by_name text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (staff_id, effective_from)
);
-- Starting row for staff added before salary history existed
INSERT INTO staff_salary_history (business_id, staff_id, monthly_salary, effective_from, reason)
  SELECT s.business_id, s.id, s.monthly_salary, (s.created_at AT TIME ZONE 'Asia/Kolkata')::date, 'Starting salary' FROM staff s
  WHERE s.monthly_salary > 0 AND NOT EXISTS (SELECT 1 FROM staff_salary_history h WHERE h.staff_id = s.id);
-- Salary edited by an older version of the app that didn't write history: record it from today
INSERT INTO staff_salary_history (business_id, staff_id, monthly_salary, effective_from, reason)
  SELECT s.business_id, s.id, s.monthly_salary, (now() AT TIME ZONE 'Asia/Kolkata')::date, 'Salary updated' FROM staff s
  WHERE s.monthly_salary <> (SELECT h.monthly_salary FROM staff_salary_history h WHERE h.staff_id = s.id ORDER BY h.effective_from DESC LIMIT 1)
  ON CONFLICT (staff_id, effective_from) DO UPDATE SET monthly_salary = excluded.monthly_salary;

-- Each business's own list of documents it collects from staff
CREATE TABLE IF NOT EXISTS staff_doc_types (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        text NOT NULL,
  required    boolean NOT NULL DEFAULT true,
  active      boolean NOT NULL DEFAULT true,   -- false = taken off the list
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_doc_types_name_uq ON staff_doc_types (business_id, lower(name));

CREATE TABLE IF NOT EXISTS staff_documents (
  id               uuid PRIMARY KEY,
  business_id      bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id         bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  doc_type_id      bigint NOT NULL REFERENCES staff_doc_types(id) ON DELETE CASCADE,
  file_name        text NOT NULL,
  mime             text NOT NULL,
  size_bytes       integer NOT NULL,
  storage          text NOT NULL,                  -- 'r2' (private bucket, key = file_key) / 'db' (staff_document_files)
  file_key         text NOT NULL DEFAULT '',
  status           text NOT NULL DEFAULT 'current', -- current / replaced / deleted (the file itself is removed, this row stays as a record)
  uploaded_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  uploaded_by_name text NOT NULL DEFAULT '',
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS staff_documents_current_uq ON staff_documents (staff_id, doc_type_id) WHERE status = 'current';
CREATE TABLE IF NOT EXISTS staff_document_files (  -- used until a private bucket is connected
  document_id uuid PRIMARY KEY REFERENCES staff_documents(id) ON DELETE CASCADE,
  data        bytea NOT NULL
);
CREATE TABLE IF NOT EXISTS staff_document_log (    -- who opened, uploaded or deleted which document
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  doc_name    text NOT NULL,
  action      text NOT NULL,                       -- viewed / downloaded / uploaded / replaced / deleted
  user_id     bigint REFERENCES users(id) ON DELETE SET NULL,
  user_name   text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_document_log_staff_idx ON staff_document_log (staff_id, created_at DESC);

-- ===== Inventory: stock items, purchases, batches, recipes, stock ledger =====
-- Only new tables: nothing that already exists is changed. Quantities are always grams, millilitres or pieces.
CREATE TABLE IF NOT EXISTS inventory_items (
  id               bigserial PRIMARY KEY,
  business_id      bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name             text NOT NULL,
  unit             text NOT NULL CHECK (unit IN ('g', 'ml', 'pcs')),
  low_level        numeric(14,3) NOT NULL DEFAULT 0,      -- 0 = no low-stock alert
  shelf_life_hours integer,                               -- NULL = doesn't expire
  cost             numeric(16,6) NOT NULL DEFAULT 0,      -- latest ₹ per g / ml / piece
  started_at       timestamptz,                           -- first time stock was entered; bills before this don't reduce it
  counted_at       timestamptz,
  active           boolean NOT NULL DEFAULT true,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS inventory_items_name_uq ON inventory_items (business_id, lower(name)) WHERE active;

CREATE TABLE IF NOT EXISTS stock_purchases (
  id           bigserial PRIMARY KEY,
  business_id  bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier     text NOT NULL DEFAULT '',
  bill_no      text NOT NULL DEFAULT '',
  purchased_on date NOT NULL,
  total        numeric(12,2) NOT NULL DEFAULT 0,
  expense_id   bigint REFERENCES expenses(id) ON DELETE SET NULL,  -- when also added to Accounts & GST
  status       text NOT NULL DEFAULT 'saved',                      -- saved / cancelled
  created_by   bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_purchases_biz_idx ON stock_purchases (business_id, purchased_on DESC);

-- One row per lot bought. Each item also has one 'loose' row: it goes below zero when more is sold than the stock entered.
CREATE TABLE IF NOT EXISTS stock_batches (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  item_id     bigint NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  purchase_id bigint REFERENCES stock_purchases(id) ON DELETE SET NULL,
  qty         numeric(14,3) NOT NULL DEFAULT 0,
  qty_left    numeric(14,3) NOT NULL DEFAULT 0,
  unit_cost   numeric(16,6) NOT NULL DEFAULT 0,
  received_at timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz,
  status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'used', 'expired', 'void', 'loose'))
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_batches_loose_uq ON stock_batches (item_id) WHERE status = 'loose';
CREATE INDEX IF NOT EXISTS stock_batches_live_idx ON stock_batches (business_id, item_id) WHERE status IN ('open', 'loose');

CREATE TABLE IF NOT EXISTS recipe_lines (
  id           bigserial PRIMARY KEY,
  business_id  bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  menu_item_id bigint NOT NULL REFERENCES menu_items(id) ON DELETE CASCADE,
  item_id      bigint NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  qty          numeric(14,3) NOT NULL CHECK (qty > 0),    -- for one dish
  UNIQUE (menu_item_id, item_id)
);
CREATE INDEX IF NOT EXISTS recipe_lines_biz_idx ON recipe_lines (business_id);

-- Every change to stock, in and out. Stock in hand = the total of an item's rows. Rows are only ever added.
CREATE TABLE IF NOT EXISTS stock_moves (
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  item_id     bigint NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  batch_id    bigint REFERENCES stock_batches(id) ON DELETE SET NULL,
  kind        text NOT NULL CHECK (kind IN ('opening', 'purchase', 'sale', 'waste', 'count')),
  qty         numeric(14,3) NOT NULL,                     -- + in, - out
  cost        numeric(14,4) NOT NULL DEFAULT 0,           -- ₹, same sign as qty
  reason      text NOT NULL DEFAULT '',
  ref         uuid,                                       -- ties together the rows of one entry, so it can be undone
  bill_id     bigint REFERENCES bills(id) ON DELETE SET NULL,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_moves_item_idx ON stock_moves (item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_moves_biz_idx ON stock_moves (business_id, kind, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_moves_bill_idx ON stock_moves (bill_id) WHERE bill_id IS NOT NULL;
-- What the item list shows: code, group and a small photo
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS code text NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS item_group text NOT NULL DEFAULT '';
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS photo text NOT NULL DEFAULT '';  -- small data: image; '' = picture picked from the name


-- ===== Staff portal: staff app login, invites, requests, notices =====
-- Only new tables, and new columns that are empty for everything that already exists. Safe to run again.
CREATE TABLE IF NOT EXISTS staff_logins (          -- one per mobile number, also when the person works at two businesses
  id              bigserial PRIMARY KEY,
  phone           text NOT NULL UNIQUE,            -- digits with country code
  pin_hash        text,
  verified_at     timestamptz,                     -- the number was proved with a code (an owner's invite alone doesn't prove it)
  failed_tries    integer NOT NULL DEFAULT 0,
  locked_until    timestamptz,
  session_version integer NOT NULL DEFAULT 1,      -- +1 signs the person out everywhere
  created_at      timestamptz NOT NULL DEFAULT now(),
  last_seen_at    timestamptz
);
ALTER TABLE staff ADD COLUMN IF NOT EXISTS login_id bigint REFERENCES staff_logins(id) ON DELETE SET NULL;
ALTER TABLE staff ADD COLUMN IF NOT EXISTS app_off boolean NOT NULL DEFAULT false;        -- the owner switched the staff app off for this person
ALTER TABLE staff ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN IF NOT EXISTS emergency_name text NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN IF NOT EXISTS emergency_phone text NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN IF NOT EXISTS bank_enc text NOT NULL DEFAULT '';             -- account number, encrypted (lib/secret-box.ts)
ALTER TABLE staff ADD COLUMN IF NOT EXISTS bank_last4 text NOT NULL DEFAULT '';
ALTER TABLE staff ADD COLUMN IF NOT EXISTS bank_ifsc text NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS staff_phone_idx ON staff (phone) WHERE phone <> '';
CREATE INDEX IF NOT EXISTS staff_login_idx ON staff (login_id) WHERE login_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS staff_invites (
  token_hash  text PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  created_by  bigint REFERENCES users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);
CREATE INDEX IF NOT EXISTS staff_invites_staff_idx ON staff_invites (staff_id, created_at DESC);

CREATE TABLE IF NOT EXISTS staff_requests (
  id              bigserial PRIMARY KEY,
  business_id     bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id        bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  kind            text NOT NULL CHECK (kind IN ('leave', 'half_day', 'advance', 'correction', 'profile', 'other')),
  from_date       date,
  to_date         date,
  amount          integer,
  details         jsonb NOT NULL DEFAULT '{}',     -- leave: paid; half_day: half; correction: in, out; profile: the new values; advance: how it was paid
  reason          text NOT NULL DEFAULT '',
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'cancelled')),
  decision_id     uuid,                            -- set by the one decision that won, so an approval is never applied twice
  decided_by      bigint REFERENCES users(id) ON DELETE SET NULL,
  decided_by_name text NOT NULL DEFAULT '',
  decided_at      timestamptz,
  decision_note   text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_requests_biz_idx ON staff_requests (business_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS staff_requests_staff_idx ON staff_requests (staff_id, created_at DESC);

ALTER TABLE attendance ADD COLUMN IF NOT EXISTS check_out text;
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS request_id bigint REFERENCES staff_requests(id) ON DELETE SET NULL;  -- the approved request that set this day
ALTER TABLE salary_advances ADD COLUMN IF NOT EXISTS request_id bigint REFERENCES staff_requests(id) ON DELETE SET NULL;

ALTER TABLE staff_documents ADD COLUMN IF NOT EXISTS check_status text NOT NULL DEFAULT '';   -- '' added by the owner / check = sent by staff, waiting / ok / again = owner asked for a new one
ALTER TABLE staff_documents ADD COLUMN IF NOT EXISTS check_note text NOT NULL DEFAULT '';
ALTER TABLE staff_documents ADD COLUMN IF NOT EXISTS checked_by_name text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS staff_portal_settings (
  business_id bigint PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  settings    jsonb NOT NULL DEFAULT '{}',         -- see PortalSettings in lib/portal.ts; anything missing uses the standard rule
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS staff_notices (         -- what the bell in the staff app shows
  id          bigserial PRIMARY KEY,
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  staff_id    bigint NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  icon        text NOT NULL DEFAULT 'bell',
  title       text NOT NULL,
  body        text NOT NULL DEFAULT '',
  href        text NOT NULL DEFAULT '/staff',
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_notices_staff_idx ON staff_notices (staff_id, created_at DESC);

-- ===== Public links: random tokens instead of names (same as db/link-tokens.sql) =====
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS link_token text NOT NULL DEFAULT left(replace(gen_random_uuid()::text, '-', ''), 20);
ALTER TABLE dining_tables ADD COLUMN IF NOT EXISTS link_token text NOT NULL DEFAULT left(replace(gen_random_uuid()::text, '-', ''), 20);
CREATE UNIQUE INDEX IF NOT EXISTS businesses_link_token_uq ON businesses (link_token);
CREATE UNIQUE INDEX IF NOT EXISTS dining_tables_link_token_uq ON dining_tables (link_token);

-- ===== Store managers: module access and activity log (same as db/store-manager.sql) =====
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

-- ===== Staff transfer between branches (same as db/staff-transfer.sql) =====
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

-- ===== Razorpay online payments for plans =====
-- One row per checkout started by a business owner. When it is paid, a normal row goes into payments (mode 'razorpay').
CREATE TABLE IF NOT EXISTS razorpay_orders (
  order_id    text PRIMARY KEY,                       -- Razorpay order id (order_...)
  business_id bigint NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  plan_id     integer REFERENCES plans(id) ON DELETE SET NULL,
  cycle       text NOT NULL DEFAULT 'monthly',
  list_price  integer NOT NULL DEFAULT 0,
  amount      integer NOT NULL,                       -- ₹ charged
  status      text NOT NULL DEFAULT 'created',        -- created / paid
  payment_id  text,                                   -- Razorpay payment id (pay_...)
  method      text NOT NULL DEFAULT '',               -- upi / card / netbanking / wallet
  payment_row bigint REFERENCES payments(id) ON DELETE SET NULL,
  user_id     bigint REFERENCES users(id) ON DELETE SET NULL,
  user_name   text NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  paid_at     timestamptz
);
CREATE INDEX IF NOT EXISTS razorpay_orders_biz_idx ON razorpay_orders (business_id, created_at DESC);
