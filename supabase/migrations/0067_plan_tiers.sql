-- =============================================================
-- SysRent Shop · 0067 แพ็กเกจ 5 ระดับ (฿99 · ฿175 · ฿299 · ฿399 · ฿599)
--   shops.plan รับค่าใหม่ p99 / p175 / p299 / p399 / p599 (ร้านเก่า starter / pro / max = ฿310 ทุกฟังก์ชัน ใช้ต่อได้)
--   ระบบตัวแทนราคาส่ง (shop_create_order) ให้แพ็ก p599 ใช้ได้ด้วย
--   Gmail ผู้ส่งอีเมลแจ้งลูกค้าได้หลายบัญชี (ระบบผลัดกันส่ง) → shop_mail_senders
--   ยังไม่รันไฟล์นี้ = ร้านใช้แพ็กเดิมได้ตามปกติ แต่ตั้งแพ็กใหม่ / เพิ่ม Gmail มากกว่า 1 บัญชีไม่ได้
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
alter table public.shops drop constraint if exists shops_plan_check;
alter table public.shops add constraint shops_plan_check
  check (plan in ('starter', 'pro', 'max', 'p99', 'p175', 'p299', 'p399', 'p599'));

-- ตัวแทนราคาส่ง: เพิ่ม p599 ในเงื่อนไขของฟังก์ชันสร้างออเดอร์ (แก้จากตัวที่ใช้อยู่จริง ไม่ต้องคัดลอกทั้งฟังก์ชัน)
do $$
declare src text;
begin
  select pg_get_functiondef('public.shop_create_order(uuid, uuid, jsonb, text)'::regprocedure) into src;
  if position($q$s.plan in ('pro', 'max')$q$ in src) > 0 then
    execute replace(src, $q$s.plan in ('pro', 'max')$q$, $q$s.plan in ('pro', 'max', 'p599')$q$);
  end if;
end $$;

-- Gmail ผู้ส่งหลายบัญชี
create table if not exists public.shop_mail_senders (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references public.shops(id) on delete cascade,
  email         text not null check (char_length(email) between 3 and 120),
  pass_enc      text not null,
  last_used_at  timestamptz,
  created_at    timestamptz not null default now(),
  unique (shop_id, email)
);
create index if not exists shop_mail_senders_pick on public.shop_mail_senders (shop_id, last_used_at nulls first);
alter table public.shop_mail_senders enable row level security;
-- เข้าถึงผ่านเซิร์ฟเวอร์ (service role) เท่านั้น

-- ย้าย Gmail เดิมของร้าน (shops.smtp_user) มาเป็นบัญชีแรก
insert into public.shop_mail_senders (shop_id, email, pass_enc)
select id, smtp_user, smtp_pass_enc from public.shops
 where coalesce(smtp_user, '') <> '' and coalesce(smtp_pass_enc, '') <> ''
on conflict (shop_id, email) do nothing;
