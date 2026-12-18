-- Razorpay online payments for plans. Safe to run more than once (also part of schema.sql).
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
