-- =============================================================
-- SysRent Shop · 0063 ต่อเมลในเว็บร้าน (เมนูบัญชีลูกค้า → ต่อเมล)
--   ลูกค้าผูกรายการต่อเมลกับบัญชีเว็บด้วยรหัสจากร้าน (เช่น R48213 · รหัสเดียวกับที่ใช้ใน LINE)
--   แล้วกดต่อ → หักกระเป๋าเงิน + ต่อวันหมดอายุ ในคำสั่งเดียว (ไม่มีทางหักเงินแล้วไม่ต่อ)
--   ยังไม่รันไฟล์นี้ = หน้าต่อเมลในเว็บใช้ไม่ได้ (ต่อผ่าน LINE ได้ตามเดิม)
-- รันใน Supabase → SQL Editor หลัง 0028 (รันซ้ำได้)
-- =============================================================
alter table public.shop_renewals add column if not exists customer_id uuid references public.shop_customers(id) on delete set null;
create index if not exists shop_renewals_customer on public.shop_renewals (shop_id, customer_id) where customer_id is not null;

create or replace function public.shop_renewal_wallet(p_shop uuid, p_customer uuid, p_renewal uuid, p_option uuid, p_amount numeric, p_fee numeric, p_label text)
returns date language plpgsql security definer set search_path = public as $$
declare r public.shop_renewals; bal numeric(12,2); pay uuid; new_exp date;
begin
  if p_amount is null or p_amount <= 0 or p_amount > 100000 then raise exception 'BAD_AMOUNT'; end if;
  select * into r from public.shop_renewals where id = p_renewal and shop_id = p_shop and customer_id = p_customer and status = 'active' for update;
  if not found then raise exception 'RENEWAL_NOT_FOUND'; end if;
  update public.shop_customers set balance = balance - p_amount where id = p_customer and shop_id = p_shop and balance >= p_amount returning balance into bal;
  if not found then raise exception 'INSUFFICIENT_FUNDS'; end if;
  insert into public.shop_renewal_pays (shop_id, renewal_id, option_id, line_user_id, label, amount, fee, readd, expires_at)
  values (p_shop, r.id, p_option, 'web:' || p_customer::text, left(coalesce(p_label, ''), 200), p_amount, coalesce(p_fee, 0), r.removed_at is not null, now() + interval '10 minutes')
  returning id into pay;
  insert into public.shop_wallet_tx (shop_id, customer_id, kind, amount, balance_after, ref_id, note)
  values (p_shop, p_customer, 'purchase', -p_amount, bal, pay, left('ต่อเมล ' || r.customer_email || ' · ' || coalesce(p_label, ''), 200));
  new_exp := public.shop_renewal_paid(pay, 'wallet:' || pay::text, jsonb_build_object('wallet', true));
  return new_exp;
end; $$;
revoke all on function public.shop_renewal_wallet(uuid, uuid, uuid, uuid, numeric, numeric, text) from public, anon, authenticated;
grant execute on function public.shop_renewal_wallet(uuid, uuid, uuid, uuid, numeric, numeric, text) to service_role;
