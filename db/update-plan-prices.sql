-- Plan prices from 18 Dec 2026. Yearly = 10 x monthly (2 months free).
-- Existing subscriptions keep the price they were sold at (subscriptions.price).
UPDATE plans SET price_monthly = 1999, price_yearly = 19990 WHERE slug = 'basic';
UPDATE plans SET price_monthly = 4999, price_yearly = 49990 WHERE slug = 'growth';
UPDATE plans SET price_monthly = 9999, price_yearly = 99990 WHERE slug = 'pro';

-- Single-tool prices from 15 Dec 2026, and the matching "bought separately" totals.
UPDATE addons SET price_monthly = 499 WHERE slug IN ('reviews', 'staff');
UPDATE addons SET price_monthly = 399 WHERE slug = 'loyalty';
UPDATE plans SET bought_separately = 997  WHERE slug = 'basic';
UPDATE plans SET bought_separately = 1645 WHERE slug = 'growth';
UPDATE plans SET bought_separately = 2692 WHERE slug = 'pro';
