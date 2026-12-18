-- Starter plans and add-ons. Edit prices here (or directly in the Neon console).
INSERT INTO plans (slug, name, tagline, price_monthly, price_yearly, bought_separately, popular, includes, features, sort) VALUES
('basic', 'Basic', 'Reviews and loyalty, in one place', 1999, 19990, 997, false,
  ARRAY['Review & Feedback','Loyalty Card'],
  ARRAY['Review QR and private feedback inbox','Digital stamp card, rewards and coupons','Daily alerts: birthdays and lost regulars','Customer list with visits and spend','Team logins with permissions'], 1),
('growth', 'Growth', 'Run the shop and bring customers back', 4999, 49990, 1645, true,
  ARRAY['Review & Feedback','Loyalty Card','Staff Attendance'],
  ARRAY['Everything in Basic','Staff attendance and salary slips','Google profile keyword helper','Monthly growth report'], 2),
('pro', 'Pro', 'Every tool, for busy and multi-branch businesses', 9999, 99990, 2692, false,
  ARRAY['Review & Feedback','Loyalty Card','Staff Attendance','QR Menu'],
  ARRAY['Everything in Growth','QR menu and table orders (up to 6 tables)','WhatsApp broadcasts','Accounts and GST reports','Up to 3 locations','Priority support'], 3)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO addons (slug, icon, name, description, price_monthly, sort) VALUES
('reviews', '⭐', 'Review & Feedback', 'Review QR, feedback page and private inbox', 499, 1),
('loyalty', '🎁', 'Loyalty Card & coupons', 'Stamp card, rewards and coupon codes', 399, 2),
('alerts', '💬', 'Daily alerts & win-back lists', 'Birthdays, lapsed regulars and offers ending, every morning', 99, 3),
('broadcast', '📣', 'WhatsApp broadcasts', 'Message a customer group in one click', 299, 4),
('seo', '🔎', 'Keywords & SEO helper', 'Google profile description, posts and FAQs written for you', 149, 5),
('staff', '🕘', 'Staff Attendance & Salary', 'PIN check-in, leave, advances and salary slips', 499, 6)
ON CONFLICT (slug) DO NOTHING;
