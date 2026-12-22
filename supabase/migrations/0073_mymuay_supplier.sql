-- =============================================================
-- SysRent Shop · 0073 ร้านส่ง mymuay (เติมเกม · บัตรเงินสด · เติมเงินมือถือ · เติมเน็ต)
--   mymuay ตอบ "pending" ก่อน แล้วได้ผลภายหลัง (ปกติ 1-5 นาที)
--   api_status = 'waiting' รอผล · api_ref = เลขอ้างอิงที่ส่งให้ mymuay (ถามผลด้วยเลขนี้ · ยิงซ้ำไม่ตัดเงินซ้ำ)
--   ยังไม่รันไฟล์นี้ = ร้านส่ง mymuay ส่งของอัตโนมัติไม่ได้ (ร้านส่งเจ้าอื่นใช้ได้ตามเดิม)
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
alter table public.shop_order_items add column if not exists api_ref text;
alter table public.shop_order_items drop constraint if exists shop_order_items_api_status_check;
alter table public.shop_order_items add constraint shop_order_items_api_status_check check (api_status in ('calling', 'waiting', 'ok', 'fail'));
create index if not exists shop_order_items_api_waiting on public.shop_order_items (api_status) where api_status = 'waiting';
notify pgrst, 'reload schema';
