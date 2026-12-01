-- =============================================================
-- SysRent Shop · 0066 แบบร่างสินค้า (เก็บในฐานข้อมูล · เห็นทุกเครื่อง / ทุกคนในทีม)
--   สินค้า → เพิ่ม / แก้ไขสินค้า → ปุ่ม "บันทึกแบบร่าง" → กล่อง "แบบร่าง" ในหน้าสินค้า
--   ยังไม่รันไฟล์นี้ = แบบร่างเก็บในเบราว์เซอร์เครื่องที่กด (รันแล้ว ระบบย้ายขึ้นมาให้เอง)
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
create table if not exists public.shop_product_drafts (
  id          uuid primary key default gen_random_uuid(),
  shop_id     uuid not null references public.shops(id) on delete cascade,
  key         text not null,
  data        jsonb not null default '{}'::jsonb,
  author      text not null default '',
  updated_at  timestamptz not null default now(),
  unique (shop_id, key)
);
create index if not exists shop_product_drafts_shop on public.shop_product_drafts (shop_id, updated_at desc);
alter table public.shop_product_drafts enable row level security;
-- เข้าถึงผ่านเซิร์ฟเวอร์ (service role) เท่านั้น
