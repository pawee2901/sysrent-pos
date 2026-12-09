-- =============================================================
-- SysRent Shop · 0071 ระบบตัวแทนราคาส่งเปิดให้แพ็ก ฿399 (p399) ด้วย (เดิมเฉพาะ ฿599 + ร้านเก่า)
--   แก้เงื่อนไขใน shop_create_order จากตัวที่ใช้อยู่จริง (ไม่ต้องคัดลอกทั้งฟังก์ชัน)
--   รองรับทั้งกรณีรัน 0067 แล้ว ('pro','max','p599') และยังไม่ได้รัน ('pro','max')
--   ยังไม่รันไฟล์นี้ = ตั้งตัวแทนในร้าน ฿399 ได้ แต่ตัวแทนยังซื้อได้ราคาปกติ (ไม่ได้ราคาส่ง)
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================
do $$
declare src text;
begin
  select pg_get_functiondef('public.shop_create_order(uuid, uuid, jsonb, text)'::regprocedure) into src;
  if position($q$s.plan in ('pro', 'max', 'p399', 'p599')$q$ in src) > 0 then
    return;   -- รันไปแล้ว
  elsif position($q$s.plan in ('pro', 'max', 'p599')$q$ in src) > 0 then
    execute replace(src, $q$s.plan in ('pro', 'max', 'p599')$q$, $q$s.plan in ('pro', 'max', 'p399', 'p599')$q$);
  elsif position($q$s.plan in ('pro', 'max')$q$ in src) > 0 then
    execute replace(src, $q$s.plan in ('pro', 'max')$q$, $q$s.plan in ('pro', 'max', 'p399', 'p599')$q$);
  else
    raise exception 'ไม่พบเงื่อนไขแพ็กใน shop_create_order — ต้องแก้ฟังก์ชันเอง';
  end if;
end $$;
