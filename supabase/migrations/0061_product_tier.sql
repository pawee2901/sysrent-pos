-- =============================================================
-- SysRent Shop · 0061 ระดับไอเทมของสินค้า (ธีมเกมมิ่งนีออน)
--   shop_products.tier = '' (อัตโนมัติ: ชิ้นแรก LEGENDARY · 2–3 EPIC · ที่เหลือ RARE) / legendary / epic / rare / none (ไม่แสดงระดับ)
--   ตั้งที่ สินค้า → แก้ไขสินค้า → ระดับไอเทม
--   ยังไม่รันไฟล์นี้ = ใช้ระดับอัตโนมัติตามลำดับเหมือนเดิม
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
alter table public.shop_products add column if not exists tier text not null default '';
alter table public.shop_products drop constraint if exists shop_products_tier_chk;
alter table public.shop_products add constraint shop_products_tier_chk check (tier in ('', 'legendary', 'epic', 'rare', 'none'));
