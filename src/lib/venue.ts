/**
 * Default venue catalogue. These values seed Supabase and are used as a
 * fallback when no Supabase keys are configured (demo mode).
 */

export type CourtKind = "indoor" | "outdoor" | "covered";

export interface Court {
  id: string;
  name: string;
  kind: CourtKind;
  surface: string;
  tagline: string;
  features: string[];
}

export interface RateRule {
  id: string;
  label: string;
  weekdays: number[]; // 0 = Sunday
  startMinute: number;
  endMinute: number;
  pricePerHour: number;
  priority: number;
  courtId?: string | null;
  active?: boolean; // on unless false
}

export interface Promotion {
  id: string;
  name: string;
  kind: "percent" | "fixed";
  value: number;
  weekdays: number[];
  startMinute: number;
  endMinute: number;
  bannerText: string;
  active: boolean;
}

export interface PromoCode {
  id?: string; // set once saved in the database
  code: string;
  description: string;
  kind: "percent" | "fixed";
  value: number;
  minSpend: number;
  maxDiscount?: number;
  active: boolean;
  uses: number;
  usageLimit?: number;
  endsAt?: string; // last day it works, YYYY-MM-DD
  public?: boolean; // advertised on the landing page
}

export interface Addon {
  id: string;
  name: string;
  price: number;
  unit: string;
  icon: "paddle" | "ball" | "drink" | "towel" | "coach";
}

export const VENUE = {
  name: "PickleCorner",
  city: "Quezon City, Metro Manila",
  address: "Your street address, Quezon City",
  hours: { open: 6 * 60, close: 24 * 60 }, // 6:00 AM – 12:00 MN
  slotMinutes: 30,
  holdMinutes: 10,
  bookAheadMonths: 3, // later dates go through the front desk or Messenger
  phone: "+63 917 000 0000",
  email: "hello@picklecorner.ph",
  messenger: "https://m.me/picklecorner",
  instagram: "https://instagram.com/picklecorner",
  mapUrl: "https://maps.google.com/?q=Quezon+City",
  cancellation: [
    { hoursBefore: 24, outcome: "Full refund" },
    { hoursBefore: 2, outcome: "Store credit" },
    { hoursBefore: 0, outcome: "No refund" },
  ],
};

/** Fixed UUIDs so the catalogue matches supabase/seed.sql */
export const COURT_IDS = {
  c1: "00000000-0000-4000-8000-000000000001",
  c2: "00000000-0000-4000-8000-000000000002",
  c3: "00000000-0000-4000-8000-000000000003",
  c4: "00000000-0000-4000-8000-000000000004",
};

export const COURTS: Court[] = [
  {
    id: COURT_IDS.c1,
    name: "Center Court",
    kind: "indoor",
    surface: "Pro cushion acrylic",
    tagline: "Tournament lighting. Spectator deck.",
    features: ["Air-conditioned", "LED 800 lux", "Live scoreboard"],
  },
  {
    id: COURT_IDS.c2,
    name: "Court Two",
    kind: "indoor",
    surface: "Pro cushion acrylic",
    tagline: "Our most-booked court for doubles nights.",
    features: ["Air-conditioned", "LED 800 lux", "Ball machine ready"],
  },
  {
    id: COURT_IDS.c3,
    name: "Court Three",
    kind: "covered",
    surface: "Hard acrylic",
    tagline: "Open-air breeze under a full roof.",
    features: ["Rain-proof roof", "Industrial fans", "Bench seating"],
  },
  {
    id: COURT_IDS.c4,
    name: "Court Four",
    kind: "covered",
    surface: "Hard acrylic",
    tagline: "Perfect for drills and coaching.",
    features: ["Rain-proof roof", "Coaching wall", "Industrial fans"],
  },
];

const ALL = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKENDS = [0, 6];

/** Catches any hour no other active category covers. Always on. */
export const STANDARD_RATE_ID = "standard";

export const RATE_RULES: RateRule[] = [
  { id: "r1", label: "Early bird", weekdays: ALL, startMinute: 6 * 60, endMinute: 9 * 60, pricePerHour: 350, priority: 1 },
  { id: "r2", label: "Day", weekdays: WEEKDAYS, startMinute: 9 * 60, endMinute: 17 * 60, pricePerHour: 450, priority: 1 },
  { id: "r3", label: "Peak", weekdays: WEEKDAYS, startMinute: 17 * 60, endMinute: 22 * 60, pricePerHour: 650, priority: 1 },
  { id: "r4", label: "Weekend", weekdays: WEEKENDS, startMinute: 9 * 60, endMinute: 22 * 60, pricePerHour: 700, priority: 1 },
  { id: "r5", label: "Late night", weekdays: ALL, startMinute: 22 * 60, endMinute: 24 * 60, pricePerHour: 500, priority: 1 },
  { id: "r6", label: "Center Court premium", weekdays: ALL, startMinute: 17 * 60, endMinute: 22 * 60, pricePerHour: 750, priority: 2, courtId: COURT_IDS.c1 },
  { id: STANDARD_RATE_ID, label: "Standard", weekdays: ALL, startMinute: 0, endMinute: 24 * 60, pricePerHour: 500, priority: 0 },
];

export const PROMOTIONS: Promotion[] = [
  {
    id: "p1",
    name: "Sunrise Rally",
    kind: "percent",
    value: 20,
    weekdays: WEEKDAYS,
    startMinute: 6 * 60,
    endMinute: 8 * 60,
    bannerText: "Sunrise Rally: 20% off weekday courts, 6–8 AM",
    active: true,
  },
];

export const PROMO_CODES: PromoCode[] = [
  { code: "FIRSTSERVE", description: "₱150 off your first booking", kind: "fixed", value: 150, minSpend: 500, active: true, uses: 0, usageLimit: 1000, public: true },
  { code: "BARKADA15", description: "15% off 3+ court-hours", kind: "percent", value: 15, minSpend: 1500, maxDiscount: 600, active: true, uses: 0 },
  { code: "HOLIDINK", description: "10% off over the holidays", kind: "percent", value: 10, minSpend: 0, active: true, uses: 0, endsAt: "2027-01-06" },
];

export const ADDONS: Addon[] = [
  { id: "00000000-0000-4000-9000-000000000001", name: "Pro paddle rental", price: 100, unit: "per paddle", icon: "paddle" },
  { id: "00000000-0000-4000-9000-000000000002", name: "Tube of 3 balls", price: 180, unit: "per tube", icon: "ball" },
  { id: "00000000-0000-4000-9000-000000000003", name: "Electrolyte drink", price: 75, unit: "per bottle", icon: "drink" },
  { id: "00000000-0000-4000-9000-000000000004", name: "Fresh towel", price: 50, unit: "each", icon: "towel" },
];

export const CONTENT = {
  hero: {
    title: "Four courts, open from",
    accent: "first light to midnight.",
    subtitle: "Pickleball by the hour in Quezon City. Pay with QR Ph, GCash or Maya and the court is yours.",
    cta: "Book a court",
  },
  faq: [
    { q: "Do I need an account to book?", a: "No. Enter your name and mobile number, pay, and your booking QR appears right away." },
    { q: "What payment methods do you accept?", a: "QR Ph (scan with any bank or e-wallet app), GCash, Maya and debit/credit cards. Payments are confirmed automatically, so there are no screenshots to send." },
    { q: "What if I need to cancel?", a: "Cancel more than 24 hours before for a full refund. Between 2 and 24 hours, you get store credit. Less than 2 hours before, the booking is non-refundable." },
    { q: "Can I change my time?", a: "Yes. Open Change a booking and enter your reference and mobile number. You can add time whenever the court is free, and take time off until the day before you play. We refund what you paid for the time you take off. On the day itself, please message us." },
    { q: "How far ahead can I book?", a: "Up to 3 months online, including a regular slot every week or every 2 weeks. For anything later or longer, message us on Messenger or call the front desk." },
    { q: "Can I rent paddles and balls?", a: "Yes. Add paddles, balls, drinks and towels during checkout and they'll be waiting at the desk." },
    { q: "Do you host open play?", a: "Yes, every Tuesday and Thursday night and weekend mornings, grouped by skill level. Join from the Open Play section." },
  ],
};

export function getCourt(id: string) {
  return COURTS.find((c) => c.id === id);
}
