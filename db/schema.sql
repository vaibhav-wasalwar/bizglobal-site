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
