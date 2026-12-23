<h1 align="center">PickleCorner</h1>

<p align="center">
  Court booking, online payments and an owner portal for a pickleball venue in the Philippines.
</p>

<p align="center">
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white">
  <img alt="Tailwind CSS 4" src="https://img.shields.io/badge/Tailwind_CSS-4-38BDF8?logo=tailwindcss&logoColor=white">
  <img alt="Supabase" src="https://img.shields.io/badge/Supabase-Postgres-3ECF8E?logo=supabase&logoColor=white">
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-3D-000000?logo=threedotjs&logoColor=white">
</p>

![Landing page with a 3D court and the hourly price](docs/screenshots/landing.png)

Many local courts still take bookings by chat and check GCash screenshots by hand. PickleCorner is my take on fixing that: players pick a court and pay in one flow, a verified payment confirms the booking, and the owner runs prices, promos and staff from one place.

## What it does

**Players**
- A scroll-driven landing page where a 3D court turns and the price changes with the time of day
- Several courts and hours in one checkout, with weekly or fortnightly repeats
- QR Ph, GCash, Maya and card through HitPay or PayMongo
- Voucher codes and add-ons such as paddle rental

**Front desk**
- Live view of which courts are free, in use or blocked
- Check-in by scanning the player's QR with a phone, webcam or USB scanner, or by name, mobile or reference
- Walk-ins in one step

**Owner / Manager**
- Revenue, busiest hours and court usage
- Rate categories by day, hour and court
- Vouchers with usage limits and expiry dates, landing page content, staff accounts

| Booking | Front desk |
|---|---|
| ![Choosing courts and hours](docs/screenshots/booking.png) | ![Front desk with court status and check-in list](docs/screenshots/front-desk.png) |
| **Dashboard** | **Pricing** |
| ![Revenue dashboard](docs/screenshots/dashboard.png) | ![Rate categories](docs/screenshots/pricing.png) |

## Engineering notes

- **No double bookings.** A Postgres exclusion constraint rejects overlapping bookings on a court, so two people paying at the same moment can't both get it. See [`0001_init.sql`](supabase/migrations/0001_init.sql).
- **The server sets the price.** Checkout recalculates every total and never trusts the amount sent by the browser. See [`checkout/route.ts`](src/app/api/checkout/route.ts).
- **Only the payment provider can confirm an online booking.** The server asks HitPay or PayMongo whether a checkout was paid and never trusts the browser. Webhooks have their signature checked and can safely repeat. See [`settle.ts`](src/lib/settle.ts).
- **Roles are enforced twice.** Pages check the signed-in role on the server, and row level security applies the same limits in the database. See [`auth.ts`](src/lib/auth.ts) and [`0002_staff_access.sql`](supabase/migrations/0002_staff_access.sql).

## Run it

You need Node.js 22 or later.

```bash
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). With no keys set, the app runs in **demo mode**: sample bookings are kept in your browser, no real payment is taken, and [`/login`](http://localhost:3000/login) lets you choose a role.

<details>
<summary><b>Connect Supabase and payments</b></summary>

1. Create a Supabase project. In the SQL editor, run `supabase/migrations/0001_init.sql`, then `0002_staff_access.sql`, `0003_catalogue.sql`, `0004_staff_bookings.sql`, `0005_change_times.sql` and `0006_shorten_on_the_day.sql`, then `supabase/seed.sql`.
2. Copy `.env.example` to `.env.local` and fill in the keys. Never commit that file.
3. In Supabase, add your user under Authentication, then run the "First owner" SQL at the end of `0002_staff_access.sql`.
4. Add a **test** API key from the [HitPay sandbox](https://dashboard.sandbox.hit-pay.com) as `HITPAY_API_KEY`, or a PayMongo `sk_test_…` key as `PAYMONGO_SECRET_KEY`. HitPay is used if both are set. Test payments work on localhost without a webhook. No account yet? Set `PAYMENTS_PRACTICE=1` for a practice payment page that only runs under `npm run dev`.
5. Before going live, add a webhook. In HitPay, send `payment_request.completed` to `/api/webhooks/hitpay`, then set `HITPAY_WEBHOOK_SALT`, a live `HITPAY_API_KEY` and `HITPAY_LIVE=1`. In PayMongo, send `checkout_session.payment.paid` to `/api/webhooks/paymongo` and set `PAYMONGO_WEBHOOK_SECRET`.

</details>

## Project structure

```
src/app          pages, server actions and API routes
src/components   site, booking, admin and shared UI
src/lib          pricing, availability, auth and payments
supabase         database schema, access rules and seed data
docs             user flows and screenshots
```

## Status

In active development.

- [x] Landing page, booking flow and owner portal
- [x] Staff login with roles
- [x] Database schema and access rules
- [x] Bookings, walk-ins, check-ins, reports, prices and vouchers saved in the database
- [ ] Landing page content saved in the database
- [x] Test payments end to end with HitPay
- [ ] Email and SMS confirmations
- [x] QR check-in at the front desk
- [ ] Refunds sent automatically

---

Designed and built by [Christian Jayme](https://github.com/christian-jayme).
