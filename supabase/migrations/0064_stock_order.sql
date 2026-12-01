-- =============================================================
-- SysRent Shop · 0064 ลำดับส่งของในสต็อก (ตั้งรายสินค้า)
--   shop_products.stock_order = oldest (ลงก่อน ส่งก่อน · ค่าเดิม) / newest (ลงล่าสุด ส่งก่อน) / random (สุ่ม)
--   ตั้งที่ สินค้า → แก้ไขสินค้า → ลำดับส่งของในสต็อก
--   ยังไม่รันไฟล์นี้ = ส่งชิ้นที่ลงก่อนออกไปก่อนเหมือนเดิม
-- รันใน Supabase → SQL Editor หลัง 0040 (รันซ้ำได้)
-- =============================================================
alter table public.shop_products add column if not exists stock_order text not null default 'oldest';
alter table public.shop_products drop constraint if exists shop_products_stock_order_chk;
alter table public.shop_products add constraint shop_products_stock_order_chk check (stock_order in ('oldest', 'newest', 'random'));

-- หยิบสต็อกที่ยังว่างของแพ็กเกจ ตามลำดับที่ร้านตั้งไว้ที่สินค้า (ล็อกแถวไว้จนจบคำสั่งซื้อ)
create or replace function public.shop_stock_take(p_option uuid, p_qty int)
returns table (id uuid, content text, created_at timestamptz) language plpgsql security definer set search_path = public as $$
declare ord text;
begin
  select coalesce(p.stock_order, 'oldest') into ord from public.shop_options o join public.shop_products p on p.id = o.product_id where o.id = p_option;
  return query
    select s.id, s.content, s.created_at from public.shop_stock s
     where s.option_id = p_option and s.status = 'available'
     order by case when ord = 'random' then random() else 0 end,
              case when ord = 'newest' then s.created_at end desc nulls last,
              s.created_at
     limit p_qty for update of s skip locked;
end; $$;
revoke all on function public.shop_stock_take(uuid, int) from public, anon, authenticated;
grant execute on function public.shop_stock_take(uuid, int) to service_role;

-- ซื้อ / จ่ายเงิน (เหมือน 0040 · เปลี่ยนแค่การหยิบสต็อกให้ตามลำดับที่ร้านตั้ง)
create or replace function public.shop_pay_order(p_order uuid, p_customer uuid, p_paid_by text default 'wallet')
returns public.shop_orders language plpgsql security definer set search_path = public as $$
declare o public.shop_orders; it public.shop_order_items; bal numeric(12,2); ids uuid[]; picked text; sid uuid; slabel text; dur int; left_ int;
begin
  select * into o from public.shop_orders where id = p_order for update;
  if not found or o.customer_id <> p_customer then raise exception 'ORDER_NOT_FOUND'; end if;
  if o.status <> 'pending' then raise exception 'NOT_PENDING'; end if;
  if o.expires_at < now() then update public.shop_orders set status = 'cancelled' where id = o.id; raise exception 'ORDER_EXPIRED'; end if;

  if o.coupon_id is not null then
    update public.shop_coupons set used = used + 1 where id = o.coupon_id and active and (max_uses is null or used < max_uses);
    if not found then raise exception 'COUPON_USED_UP'; end if;
    if exists (select 1 from public.shop_orders where customer_id = p_customer and coupon_id = o.coupon_id and paid_at is not null and id <> o.id) then raise exception 'COUPON_ALREADY_USED'; end if;
  end if;

  update public.shop_customers set balance = balance - o.total where id = p_customer and balance >= o.total returning balance into bal;
  if not found then raise exception 'INSUFFICIENT_FUNDS'; end if;
  insert into public.shop_wallet_tx (shop_id, customer_id, kind, amount, balance_after, ref_id, note)
  values (o.shop_id, p_customer, 'purchase', -o.total, bal, o.id, 'ซื้อสินค้า #' || o.code);

  for it in select * from public.shop_order_items where order_id = o.id for update loop
    if it.fulfillment = 'stock' then
      select array_agg(id), string_agg(content, E'\n' order by created_at) into ids, picked from (
        select id, content, created_at from public.shop_stock_take(it.option_id, it.qty)) s;
      if coalesce(array_length(ids, 1), 0) < it.qty then
        -- พรีออเดอร์ (หรือของหมดระหว่างรอจ่าย แต่ร้านเปิดพรีออเดอร์) = รอคิว · ส่งเองเมื่อเติมสต็อก
        if it.preorder or exists (select 1 from public.shop_products where id = it.product_id and preorder) then
          update public.shop_order_items set status = 'queued', preorder = true, updated_at = now() where id = it.id;
          continue;
        end if;
        raise exception 'OUT_OF_STOCK:%', it.name;
      end if;
      update public.shop_stock set status = 'sold', sold_at = now(), order_item_id = it.id where id = any(ids);
      update public.shop_order_items set status = 'delivered', delivered = picked, updated_at = now() where id = it.id;
    elsif it.fulfillment = 'slot' then
      select coalesce(duration_days, 30) into dur from public.shop_options where id = it.option_id;
      select s.id, s.label into sid, slabel from public.shop_slots s join public.shop_accounts a on a.id = s.account_id
       where a.product_id = it.product_id and a.status = 'active' and s.status = 'free' and public.shop_account_fits(a.renew_at, dur)
       order by a.renew_at asc nulls last, (select count(*) from public.shop_slots x where x.account_id = a.id and x.status = 'used') desc, a.created_at, s.sort
       limit 1 for update of s skip locked;
      if sid is null then raise exception 'OUT_OF_STOCK:%', it.name; end if;
      update public.shop_slots set status = 'used' where id = sid;
      insert into public.shop_subscriptions (shop_id, customer_id, slot_id, product_id, order_item_id, ends_at)
      values (o.shop_id, p_customer, sid, it.product_id, it.id, now() + make_interval(days => dur));
      update public.shop_order_items set status = 'delivered', updated_at = now(),
        delivered = 'โปรไฟล์ ' || slabel || ' · ใช้ได้ ' || dur || ' วัน — ดูอีเมล / รหัส / PIN ที่หน้า "บัญชีของฉัน"' where id = it.id;
    else
      update public.shop_order_items set status = 'queued', updated_at = now() where id = it.id;
    end if;
  end loop;
  select count(*) into left_ from public.shop_order_items where order_id = o.id and status <> 'delivered';
  update public.shop_orders set status = case when left_ = 0 then 'completed' else 'processing' end,
    paid_by = case when p_paid_by = 'promptpay' then 'promptpay' else 'wallet' end, paid_at = now()
   where id = o.id returning * into o;
  return o;
end; $$;

-- เติมสต็อกแล้วส่งให้คิวพรีออเดอร์ (เหมือน 0040 · หยิบสต็อกตามลำดับที่ร้านตั้ง)
create or replace function public.shop_fill_preorders(p_option uuid)
returns setof uuid language plpgsql security definer set search_path = public as $$
declare it record; ids uuid[]; picked text; left_ int;
begin
  for it in select i.id, i.qty, i.order_id from public.shop_order_items i join public.shop_orders o on o.id = i.order_id
    where i.option_id = p_option and i.status = 'queued' and i.preorder and o.paid_at is not null
    order by o.paid_at, i.id for update of i skip locked loop
    select array_agg(id), string_agg(content, E'
' order by created_at) into ids, picked from (
      select id, content, created_at from public.shop_stock_take(p_option, it.qty)) s;
    if coalesce(array_length(ids, 1), 0) < it.qty then exit; end if;
    update public.shop_stock set status = 'sold', sold_at = now(), order_item_id = it.id where id = any(ids);
    update public.shop_order_items set status = 'delivered', delivered = picked, updated_at = now() where id = it.id;
    select count(*) into left_ from public.shop_order_items where order_id = it.order_id and status not in ('delivered', 'refunded');
    if left_ = 0 then update public.shop_orders set status = 'completed' where id = it.order_id; end if;
    return next it.id;
  end loop;
end; $$;
