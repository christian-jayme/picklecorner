# PickleCorner: Rough User Flows

Three kinds of people use the system: **Players** (customers), **Front desk staff**, and the **Owner/Manager**.

---

## 1. Player: book a court (main flow)

```
[Sees FB post / Google / walks by]
        │
        ▼
Landing page ── sees courts, prices, promos, hours, location
        │  "Book Now"
        ▼
Pick DATE ──► Availability grid (courts × hours, price in each cell)
        │      grey = taken, green = open, tag = promo/off-peak
        ▼
Select court(s) + time slots (can pick several, e.g. Court 1 & 2, 7–9pm)
        │
        ▼
Optional add-ons (paddle rental, balls, drinks)
        │
        ▼
Details: name, mobile, email  (no account needed; optional login)
Promo code? ──► discount applied, total updated
        │
        ▼
Review summary + cancellation policy ──► "Pay ₱X"
        │        ⏱ slot HELD for 10 min
        ▼
Choose payment: QR Ph (default) │ GCash │ Maya │ Card
        │
        ▼
PayMongo page: scan QR / approve in app
        │
   ┌────┴─────────────┐
 Paid               Not paid / timeout
   │                  │
   ▼                  ▼
✅ Booking CONFIRMED   Hold released, slot opens again
   • Confirmation page   ("Payment not completed, try again")
   • Email + SMS with booking QR code
   • "Manage booking" link
```

**What the player expects:**
- See prices and open slots right away, without signing up
- Pay with GCash/Maya/QR Ph within about 2 minutes, and get **instant confirmation** (no "wait for admin")
- Get a receipt or QR code they can screenshot
- A reminder SMS about 2 hours before play

## 2. Player: on game day

```
Arrives ──► shows booking QR at desk (or self-scan QR at entrance)
        ──► staff scans ──► "Checked in ✔ Court 2, 7–9pm"
        ──► plays
```

## 3. Player: change of plans

```
Opens "Manage booking" link (from email/SMS)
   ├── Reschedule ──► picks new slot (same price or pays difference)
   ├── Cancel
   │     ├─ >24h before  → full refund (or store credit)
   │     ├─ 2–24h before → store credit only
   │     └─ <2h          → no refund
   └── Pasalo (P1) ──► transfer booking to a friend's name/number
```
_The time windows are examples; the owner sets them in admin._

## 4. Player: Open Play (P1)

```
Landing/Open Play page ──► list of sessions (date, level, slots left, ₱/head)
   ──► Join ──► pay ──► confirmed
   └─ Full? ──► join waitlist ──► auto-promoted when someone cancels ──► SMS "You're in, pay within 15 min"
```

---

## 5. Front desk staff: daily operations

```
Login (staff account) ──► TODAY'S CALENDAR BOARD (courts × hours)
   │
   ├── Player arrives ──► Scan QR ──► Check in
   │                        └─ no booking? ──► walk-in flow ↓
   │
   ├── Walk-in / phone booking
   │     pick court & time ──► enter name/mobile ──► payment: Cash │ GCash QR │ Card
   │     ──► booking saved (tagged "walk-in", who encoded it)
   │
   ├── Manual payment proofs queue (if enabled)
   │     view screenshot + ref no. ──► Approve / Reject
   │
   ├── Block a court (maintenance, private event)
   │
   ├── Mark no-show (15 min after start, no check-in)
   │
   └── End of shift ──► EOD cash drawer report
         (cash collected vs system, per payment method) ──► submit
```

**What staff expects:** one screen showing who's playing where right now, fast walk-in entry, and no guessing whether someone paid.

---

## 6. Owner / Manager: running the business

```
Login ──► DASHBOARD
   │  today's revenue, bookings, court utilization %, upcoming, pending items
   │
   ├── REPORTS & ANALYTICS
   │     sales by date / court / payment method / promo
   │     utilization heatmap (which hours are dead?)
   │     new vs returning customers, cancellations, no-shows
   │     gateway fees paid ──► export CSV/Excel
   │
   ├── PRICING
   │     base rates per court
   │     peak / off-peak / morning bands per weekday
   │     holiday overrides ──► preview price grid ──► publish
   │
   ├── PROMOS & DISCOUNTS
   │     promo codes (%, fixed, min spend, dates, usage limits)
   │     automatic promos ("6–9am 20% off", "Book 3 get 1 free")
   │     see promo performance (redemptions, revenue)
   │
   ├── LANDING PAGE CONTENT
   │     edit hero, photos, courts, FAQ, hours, policies, contact
   │     promo banner ──► preview ──► publish
   │
   ├── COURTS & SETTINGS
   │     add/disable courts, operating hours, slot length,
   │     hold time, cancellation/refund rules, SMS/email templates
   │
   ├── CUSTOMERS
   │     list, visits, total spend, notes, tags
   │
   ├── BOOKINGS
   │     search any booking ──► refund / reschedule / cancel (logged)
   │
   └── STAFF & AUDIT LOG
         add staff, assign role (Owner / Manager or Front desk)
         see who changed prices, gave discounts, refunded
```

**Typical owner loop:**
```
Check dashboard ─► spot dead hours on heatmap ─► create off-peak promo
      ▲                                                  │
      └──── review promo report next week ◄──────────────┘
```

---

## 7. Behind the scenes (automatic)

| Trigger | What the system does |
|---|---|
| Player starts checkout | Holds the slot for 10 min |
| PayMongo webhook "paid" | Confirms booking, sends email + SMS with QR |
| Hold expires unpaid | Releases the slot |
| 2h before booking | Reminder SMS |
| 15 min after start, no check-in | Flags as possible no-show |
| Cancellation within policy | Refund or store credit issued |
| Waitlist spot opens | Notifies the next person in line |
| Midnight | Daily summary for the owner (email) |
