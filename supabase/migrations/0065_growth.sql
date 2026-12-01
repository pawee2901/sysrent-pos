-- =============================================================
-- SysRent Shop · 0065 ชวนเพื่อน · แต้มสะสม · ประวัติการทำงานของแอดมิน
--   shops.loyalty = { ref: { on, reward, friend, min }, points: { on, per, worth, min } }
--     ref    : เพื่อนสมัครผ่านลิงก์ + จ่ายออเดอร์แรก ≥ min → คนชวนได้ reward บาท · เพื่อนได้ friend บาท (เข้ากระเป๋า)
--     points : ทุก per บาทที่จ่าย = 1 แต้ม · แลก 1 แต้ม = worth บาท (เข้ากระเป๋า) · แลกขั้นต่ำ min แต้ม
--   ยังไม่รันไฟล์นี้ = ไม่มีระบบชวนเพื่อน / แต้ม / ประวัติแอดมิน (ส่วนอื่นใช้ได้ตามปกติ)
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
alter table public.shops add column if not exists loyalty jsonb not null default '{}'::jsonb;
alter table public.shop_customers add column if not exists points int not null default 0;
alter table public.shop_customers add column if not exists referred_by uuid references public.shop_customers(id) on delete set null;
do $$ begin
  alter table public.shop_customers add constraint shop_customers_points_chk check (points >= 0);
exception when duplicate_object then null; end $$;
create index if not exists shop_customers_ref on public.shop_customers (referred_by) where referred_by is not null;

-- ประวัติแต้ม
create table if not exists public.shop_point_tx (
  id             bigserial primary key,
  shop_id        uuid not null references public.shops(id) on delete cascade,
  customer_id    uuid not null references public.shop_customers(id) on delete cascade,
  kind           text not null check (kind in ('earn', 'redeem', 'refund', 'adjust')),
  delta          int not null,
  balance_after  int not null,
  ref_id         uuid,
  note           text not null default '',
  created_at     timestamptz not null default now()
);
create index if not exists shop_point_tx_customer on public.shop_point_tx (customer_id, created_at desc);
create index if not exists shop_point_tx_shop on public.shop_point_tx (shop_id, created_at desc);
create unique index if not exists shop_point_tx_earn_once on public.shop_point_tx (customer_id, ref_id) where kind = 'earn';

-- รางวัลชวนเพื่อน (เพื่อนหนึ่งคนให้รางวัลได้ครั้งเดียว)
create table if not exists public.shop_referrals (
  id            bigserial primary key,
  shop_id       uuid not null references public.shops(id) on delete cascade,
  referrer_id   uuid not null references public.shop_customers(id) on delete cascade,
  referred_id   uuid not null unique references public.shop_customers(id) on delete cascade,
  order_id      uuid references public.shop_orders(id) on delete set null,
  reward        numeric(12,2) not null default 0,
  friend_reward numeric(12,2) not null default 0,
  created_at    timestamptz not null default now()
);
create index if not exists shop_referrals_referrer on public.shop_referrals (referrer_id, created_at desc);

-- ประวัติการทำงานของแอดมิน
create table if not exists public.shop_audit (
  id          bigserial primary key,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  actor       text not null default '',          -- เจ้าของร้าน / @ชื่อแอดมิน
  area        text not null default '',          -- เมนู (สินค้า · ลูกค้า · ออเดอร์ ...)
  action      text not null default '',
  detail      text not null default '',
  ip          text not null default '',
  created_at  timestamptz not null default now()
);
create index if not exists shop_audit_shop on public.shop_audit (shop_id, created_at desc);

-- เพิ่ม / ลดแต้ม (ลดเกินที่มี = เหลือ 0 · ได้แต้มจากออเดอร์เดียวกันซ้ำไม่ได้)
create or replace function public.shop_points_add(p_shop uuid, p_customer uuid, p_delta int, p_kind text, p_ref uuid, p_note text)
returns int language plpgsql security definer set search_path = public as $$
declare cur int; nxt int;
begin
  if p_delta = 0 then return null; end if;
  if p_kind = 'earn' and exists (select 1 from public.shop_point_tx where customer_id = p_customer and ref_id = p_ref and kind = 'earn') then return null; end if;
  select points into cur from public.shop_customers where id = p_customer and shop_id = p_shop for update;
  if not found then raise exception 'CUSTOMER_NOT_FOUND'; end if;
  nxt := greatest(0, cur + p_delta);
  if nxt = cur then return cur; end if;
  update public.shop_customers set points = nxt where id = p_customer;
  insert into public.shop_point_tx (shop_id, customer_id, kind, delta, balance_after, ref_id, note)
  values (p_shop, p_customer, p_kind, nxt - cur, nxt, p_ref, left(coalesce(p_note, ''), 200));
  return nxt;
end; $$;

-- แลกแต้มเป็นเงินในกระเป๋า (หักแต้ม + เพิ่มเงิน ในคำสั่งเดียว)
create or replace function public.shop_points_redeem(p_shop uuid, p_customer uuid, p_points int, p_worth numeric)
returns numeric language plpgsql security definer set search_path = public as $$
declare pts int; bal numeric(12,2); amt numeric(12,2);
begin
  if p_points <= 0 or p_worth <= 0 then raise exception 'BAD_AMOUNT'; end if;
  amt := round(p_points * p_worth, 2);
  if amt <= 0 or amt > 100000 then raise exception 'BAD_AMOUNT'; end if;
  update public.shop_customers set points = points - p_points where id = p_customer and shop_id = p_shop and points >= p_points returning points into pts;
  if not found then raise exception 'NOT_ENOUGH_POINTS'; end if;
  update public.shop_customers set balance = balance + amt where id = p_customer returning balance into bal;
  insert into public.shop_point_tx (shop_id, customer_id, kind, delta, balance_after, note) values (p_shop, p_customer, 'redeem', -p_points, pts, 'แลกเป็นเงิน ' || amt || ' บาท');
  insert into public.shop_wallet_tx (shop_id, customer_id, kind, amount, balance_after, note) values (p_shop, p_customer, 'adjust', amt, bal, 'แลกแต้ม ' || p_points || ' แต้ม');
  return bal;
end; $$;

do $$
declare f text;
begin
  foreach f in array array['shop_points_add(uuid, uuid, int, text, uuid, text)', 'shop_points_redeem(uuid, uuid, int, numeric)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

alter table public.shop_point_tx enable row level security;
alter table public.shop_referrals enable row level security;
alter table public.shop_audit enable row level security;
