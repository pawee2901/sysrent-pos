-- =============================================================
-- SysRent Shop · 0068 ขายนอกเว็บ + ฟอร์มขอสินค้า (คำขอพิเศษ)
--   ขายนอกเว็บ: หลังบ้าน → ออเดอร์ → ขายนอกเว็บ (ลูกค้า + ยอดขายที่ไม่ได้ผ่านเว็บ · ลงบัญชีรายรับให้ถ้ามีระบบบัญชี)
--   คำขอพิเศษ: กล่อง "ฟอร์มขอสินค้า" ในหน้าร้าน → หลังบ้าน → ออเดอร์ → คำขอพิเศษ
--   จำนวนต่อเดือนกำหนดตามแพ็ก (lib/plan.ts) · อันดับคนเติมเงิน / โหมดมืด ไม่ต้องใช้ตารางใหม่
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
create table if not exists public.shop_offline_customers (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  contact     text not null default '' check (char_length(contact) <= 120),
  note        text not null default '' check (char_length(note) <= 300),
  created_at  timestamptz not null default now()
);
create index if not exists shop_offline_customers_shop on public.shop_offline_customers (shop_id, created_at desc);

create table if not exists public.shop_offline_orders (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops(id) on delete cascade,
  customer_id  uuid references public.shop_offline_customers(id) on delete set null,
  item         text not null check (char_length(item) between 1 and 200),
  qty          int not null default 1 check (qty between 1 and 10000),
  amount       numeric(12,2) not null check (amount >= 0 and amount <= 10000000),
  cost         numeric(12,2) check (cost is null or (cost >= 0 and cost <= 10000000)),
  method       text not null default 'transfer' check (method in ('transfer', 'cash', 'wallet', 'other')),
  sold_on      date not null default ((now() at time zone 'Asia/Bangkok')::date),
  note         text not null default '' check (char_length(note) <= 300),
  created_at   timestamptz not null default now()
);
create index if not exists shop_offline_orders_shop on public.shop_offline_orders (shop_id, sold_on desc);

create table if not exists public.shop_requests (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references public.shops(id) on delete cascade,
  customer_id  uuid references public.shop_customers(id) on delete set null,
  name         text not null default '' check (char_length(name) <= 80),
  contact      text not null check (char_length(contact) between 1 and 120),
  item         text not null check (char_length(item) between 1 and 120),
  detail       text not null default '' check (char_length(detail) <= 1000),
  status       text not null default 'new' check (status in ('new', 'doing', 'done', 'rejected')),
  reply        text not null default '' check (char_length(reply) <= 500),
  ip_hash      text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists shop_requests_shop on public.shop_requests (shop_id, created_at desc);

alter table public.shop_offline_customers enable row level security;
alter table public.shop_offline_orders enable row level security;
alter table public.shop_requests enable row level security;
-- เข้าถึงผ่านเซิร์ฟเวอร์ (service role) เท่านั้น
