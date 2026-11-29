-- =============================================================
-- SysRent Shop · 0059 เอฟเฟกต์ตอนชี้เมาส์ที่กล่อง (ตั้งค่าร้าน → หน้าตาร้าน → ฟอนต์ · เพลง · เอฟเฟกต์)
--   shops.hover_fx = theme (ตามธีม) / none / lift / grow / tilt / glow / ring / shine / spotlight / bounce / wiggle / float / pop / rainbow / zoomimg / press
--   ยังไม่รันไฟล์นี้ = หน้าร้านใช้งานได้ตามปกติ (ไม่มีเอฟเฟกต์ตอนชี้)
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
alter table public.shops add column if not exists hover_fx text not null default 'theme';
alter table public.shops drop constraint if exists shops_hover_fx_len;
alter table public.shops add constraint shops_hover_fx_len check (char_length(hover_fx) <= 20);
