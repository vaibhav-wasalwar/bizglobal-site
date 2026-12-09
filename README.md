# BizGlobal website

Marketing site for BizGlobal's growth tools (reviews, loyalty card, staff attendance, QR menu),
built with **Next.js 16 (App Router)** and **Neon** serverless Postgres.

## What's included
- Home page: hero with product picker, 4 product sections, "up and running" steps,
  restaurant-app band, plans with monthly/yearly toggle and add-ons (loaded from Neon),
  gaming clubs, industries, FAQ, contact section with call-back form, floating WhatsApp button.
- Product pages: `/reviews`, `/loyalty-card`, `/staff-attendance`, `/qr-menu`
- `/demo` – 4-step demo booking form → saved in Neon (`demo_requests`)
- Call-back forms (home, restaurant app, gaming) → saved in Neon (`leads`)
- `/restaurant-app`, `/gaming`, `/for/<industry>`, `/privacy`, `/login` (placeholder)
- `/login` – sign-in with three tabs:
  - **Business**: email + password, or a WhatsApp code; forgot password; register a new business (`/register`);
    staff join with an invite code from the owner (`/join`)
  - **Customer**: mobile number + WhatsApp one-time code (account is created automatically)
  - **BizGlobal team**: email + password, or WhatsApp code; logins are created by the super admin
- `/account` – dashboard for whoever is signed in (business owner/staff, customer, or team)
- `/admin/login` → `/admin` – separate super-admin panel (ADMIN_USERNAME / ADMIN_PASSWORD from .env):
  demo bookings, call-back requests, businesses, customers, and adding/switching off team logins

### WhatsApp codes and reset emails
Sending is **not connected yet** (`lib/whatsapp.ts`). Until it is, codes and reset links are printed in the
server terminal, and in development they're also shown on screen so you can test. To go live, get a
WhatsApp Business API provider with an approved authentication template and set `WHATSAPP_API_TOKEN`,
`WHATSAPP_PHONE_NUMBER_ID` and `WHATSAPP_OTP_TEMPLATE`; plug an email provider into `sendResetLink`.

## Setup
1. Install Node.js 20+ and run `npm install`.
2. Create a project at https://console.neon.tech, copy the **pooled** connection string.
3. Copy `.env.example` to `.env` and fill in `DATABASE_URL`, `ADMIN_PASSWORD`, `NEXT_PUBLIC_WHATSAPP_NUMBER`.
4. Create tables and starter plans: `npm run db:setup` (safe to re-run after updates)
5. Run locally: `npm run dev` → http://localhost:3000 (super admin: http://localhost:3000/admin/login).

## Customising
- **All text, products, prices, FAQ, WhatsApp number:** `lib/content.ts`
- **Plans and add-ons:** edit rows in the `plans` / `addons` tables in Neon (or `db/seed.sql` before setup).
  The site re-reads them every 5 minutes.
- **Colours and fonts:** variables at the top of `app/globals.css`, fonts in `app/layout.tsx`.
- **Logo:** `components/Logo.tsx` (replace the letter mark with an image in `/public`).
- **Product images:** `components/ProductVisual.tsx` shows placeholder phone mock-ups.

## Deploy
Push to GitHub and import into Vercel (or Netlify). Add the same env vars in the host's settings.
Vercel's Neon integration can create `DATABASE_URL` for you.
