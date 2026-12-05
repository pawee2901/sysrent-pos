-- ตัวคั่นกลุ่มแพ็กเกจ (เช่น "มือถือ ไอแพด คอม" / "ทุกอุปกรณ์") · ว่าง = ไม่มีหัวกลุ่ม
alter table public.shop_options add column if not exists grp text not null default '';
