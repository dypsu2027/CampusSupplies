# Reduce, Reuse, CampusSupplies

A marketplace for college students buying and selling furniture and decor from college homes. Built for ENGR 310.

## Features
- **Homepage** – what it is, who it's for, and pricing (`app/page.js`, pricing in `lib/plans.js`)
- **Accounts** – sign up, log in, stay logged in for 30 days. Passwords are hashed with bcrypt and stored in **Neon Postgres** (`app/actions.js`, `lib/auth.js`, `lib/db.js`)
- **AI listing helper** – upload a photo or a few words and Claude writes the title, description, category and a fair student price (`app/api/ai/listing/route.js`)
- **Stripe checkout** – Seller Pro subscription, $1/month, in Stripe test mode; Pro unlocks only after the server confirms payment with Stripe (`app/api/checkout/route.js`). A Stripe webhook (`app/api/stripe/webhook/route.js`) also saves paid access if the buyer closes the tab, and removes it when a subscription is cancelled
- **Demo account** – `demo@demo.com` / `password123!`, created automatically with full Seller Pro access

See [PRICING.md](PRICING.md) for plans and premium features.

## Deploy on Vercel
1. Import this repo in Vercel (Framework Preset: **Next.js**).
2. Under **Settings → Environment Variables**, add each name from `.env.example`.
3. Redeploy. The first visit creates the database tables and the demo account in Neon.

## Run locally
1. Copy `.env.example` to `.env.local` and fill in each value.
2. `npm install`, then `npm run dev`, then open http://localhost:3000

Stripe test card: `4242 4242 4242 4242`, any future date, any CVC.
