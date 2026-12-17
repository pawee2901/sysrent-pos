-- =============================================================
-- SysRent Shop · 0072 เติมเงินแบบไม่ต้องกรอกยอด (ร้านที่รับเงินแบบเลขบัญชีธนาคาร)
--   ลูกค้าเห็นเลขบัญชีทันที โอนเท่าไหร่ก็ได้ แล้วแนบสลิป → เติมตามยอดจริงในสลิป
--   ยังไม่รันไฟล์นี้ = หน้าเติมเงินยังให้กรอกยอดก่อนเหมือนเดิม
-- รันใน Supabase → SQL Editor (รันซ้ำได้)
-- =============================================================

-- สลิปผ่านแล้ว → สร้างรายการเติมเงิน + เติมกระเป๋า ในธุรกรรมเดียว
-- กันสลิปซ้ำ: การเติมเงิน / จ่ายออเดอร์ (unique shop_id + trans_ref) และการต่อเมล
create or replace function public.shop_credit_open_slip(p_shop uuid, p_customer uuid, p_amount numeric, p_ref text, p_slip jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare tid uuid; nb numeric(12,2);
begin
  if p_amount is null or p_amount <= 0 then raise exception 'BAD_AMOUNT'; end if;
  if coalesce(p_ref, '') = '' then raise exception 'BAD_REF'; end if;
  perform 1 from public.shop_customers where id = p_customer and shop_id = p_shop for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.shop_topups where shop_id = p_shop and trans_ref = p_ref)
     or exists (select 1 from public.shop_renewal_pays where shop_id = p_shop and trans_ref = p_ref) then
    raise exception 'DUPLICATE_SLIP';
  end if;
  insert into public.shop_topups (shop_id, customer_id, amount, status, attempts, trans_ref, slip, expires_at, paid_at)
  values (p_shop, p_customer, p_amount, 'paid', 1, p_ref, p_slip, now(), now()) returning id into tid;
  update public.shop_customers set balance = balance + p_amount where id = p_customer returning balance into nb;
  insert into public.shop_wallet_tx (shop_id, customer_id, kind, amount, balance_after, ref_id, note)
  values (p_shop, p_customer, 'topup', p_amount, nb, tid, 'เติมเงินโอนเข้าบัญชี');
  return nb;
end; $$;
revoke all on function public.shop_credit_open_slip(uuid, uuid, numeric, text, jsonb) from public, anon, authenticated;
grant execute on function public.shop_credit_open_slip(uuid, uuid, numeric, text, jsonb) to service_role;

-- นับครั้งที่แนบสลิป (กันยิงถี่จนเปลืองค่าตรวจสลิปของร้าน) · สร้างท้ายสุด: เว็บดูจากตารางนี้ว่ารันไฟล์นี้แล้ว
create table if not exists public.shop_slip_tries (
  id          bigint generated always as identity primary key,
  shop_id     uuid not null references public.shops(id) on delete cascade,
  customer_id uuid not null references public.shop_customers(id) on delete cascade,
  error       text,
  created_at  timestamptz not null default now()
);
create index if not exists shop_slip_tries_cust on public.shop_slip_tries (customer_id, created_at desc);
alter table public.shop_slip_tries enable row level security;
revoke all on public.shop_slip_tries from anon, authenticated;
grant all on public.shop_slip_tries to service_role;

notify pgrst, 'reload schema';
