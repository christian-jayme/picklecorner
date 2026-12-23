-- Seed catalogue data matching src/lib/venue.ts
insert into courts (id, name, kind, surface, description, sort_order) values
  ('00000000-0000-4000-8000-000000000001', 'Center Court', 'indoor', 'Pro cushion acrylic', 'Tournament lighting. Spectator deck.', 1),
  ('00000000-0000-4000-8000-000000000002', 'Court Two', 'indoor', 'Pro cushion acrylic', 'Our most-booked court for doubles nights.', 2),
  ('00000000-0000-4000-8000-000000000003', 'Court Three', 'covered', 'Hard acrylic', 'Open-air breeze under a full roof.', 3),
  ('00000000-0000-4000-8000-000000000004', 'Court Four', 'covered', 'Hard acrylic', 'Perfect for drills and coaching.', 4)
on conflict (id) do nothing;

insert into rate_rules (label, weekdays, start_minute, end_minute, price_per_hour, priority, court_id) values
  ('Early bird', '{0,1,2,3,4,5,6}', 360, 540, 350, 1, null),
  ('Day', '{1,2,3,4,5}', 540, 1020, 450, 1, null),
  ('Peak', '{1,2,3,4,5}', 1020, 1320, 650, 1, null),
  ('Weekend', '{0,6}', 540, 1320, 700, 1, null),
  ('Late night', '{0,1,2,3,4,5,6}', 1320, 1440, 500, 1, null),
  ('Center Court premium', '{0,1,2,3,4,5,6}', 1020, 1320, 750, 2, '00000000-0000-4000-8000-000000000001'),
  ('Standard', '{0,1,2,3,4,5,6}', 0, 1440, 500, 0, null); -- any hour no other category covers

insert into promotions (name, kind, value, weekdays, start_minute, end_minute, banner_text) values
  ('Sunrise Rally', 'percent', 20, '{1,2,3,4,5}', 360, 480, 'Sunrise Rally: 20% off weekday courts, 6–8 AM');

insert into promo_codes (code, description, kind, value, min_spend, max_discount, usage_limit, ends_at, is_public) values
  ('FIRSTSERVE', '₱150 off your first booking', 'fixed', 150, 500, null, 1000, null, true),
  ('BARKADA15', '15% off 3+ court-hours', 'percent', 15, 1500, 600, null, null, false),
  ('HOLIDINK', '10% off over the holidays', 'percent', 10, 0, null, null, '2027-01-06 23:59:59+08', false)
on conflict (code) do nothing;

insert into addons (id, name, price, unit) values
  ('00000000-0000-4000-9000-000000000001', 'Pro paddle rental', 100, 'per paddle'),
  ('00000000-0000-4000-9000-000000000002', 'Tube of 3 balls', 180, 'per tube'),
  ('00000000-0000-4000-9000-000000000003', 'Electrolyte drink', 75, 'per bottle'),
  ('00000000-0000-4000-9000-000000000004', 'Fresh towel', 50, 'each');
