import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { audited } from '@/lib/audit';
import { thMonth } from '@/lib/admin-page';
import { can, featureMsg, overLimit } from '@/lib/plan';

const MISSING = 'ต้องรัน SQL 0068_offline_requests.sql ใน Supabase ก่อน';
const id = z.string().uuid();
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'วันที่ไม่ถูกต้อง');
const customer = { name: z.string().trim().min(1, 'ใส่ชื่อลูกค้า').max(80), contact: z.string().trim().max(120).default(''), note: z.string().trim().max(300).default('') };
const order = {
  customer_id: id.nullable().default(null), item: z.string().trim().min(1, 'ใส่สินค้า / รายการ').max(200), qty: z.number().int().min(1).max(10000).default(1),
  amount: z.number().min(0).max(10_000_000), cost: z.number().min(0).max(10_000_000).nullable().default(null),
  method: z.enum(['transfer', 'cash', 'wallet', 'other']).default('transfer'), sold_on: day, note: z.string().trim().max(300).default(''),
};
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('customer_add'), ...customer }),
  z.object({ action: z.literal('customer_update'), id, ...customer }),
  z.object({ action: z.literal('customer_delete'), id }),
  z.object({ action: z.literal('order_add'), ...order }),
  z.object({ action: z.literal('order_update'), id, ...order }),
  z.object({ action: z.literal('order_delete'), id }),
]);
const missing = (e: { code?: string } | null) => !!e && ['42P01', 'PGRST205', '42703', 'PGRST204'].includes(e.code ?? '');
const ref = (oid: string) => `offline:${oid}`.slice(0, 40);

/** ลงบัญชีรายรับ (ร้านที่มีระบบบัญชี) · ยอด 0 / ยังไม่รัน 0058 = ข้าม */
async function ledger(shopId: string, plan: string, oid: string, o: { item: string; amount: number; sold_on: string }) {
  const d = db();
  await d.from('shop_ledger').delete().eq('shop_id', shopId).eq('ref', ref(oid));
  if (!can(plan, 'accounting') || !(o.amount > 0)) return;
  await d.from('shop_ledger').insert({ shop_id: shopId, kind: 'in', on_date: o.sold_on, category: 'ขายนอกเว็บ', note: o.item.slice(0, 200), amount: o.amount, ref: ref(oid) });
}

/** หลังบ้าน → ขายนอกเว็บ: ลูกค้าออฟไลน์ + ออเดอร์ที่ขายนอกเว็บ */
export const POST = audited('ขายนอกเว็บ', async (req: Request) => {
  const a = await requireAdmin('orders');
  if ('res' in a) return a.res;
  if (!can(a.shop.plan, 'offline')) return fail(featureMsg('offline'), 403);
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const d = db(), x = b.data, sid = a.shop.id;
  const done = (e: { code?: string; message?: string } | null, extra: Record<string, unknown> = {}) =>
    e ? fail(missing(e) ? MISSING : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true, ...extra });

  if (x.action === 'customer_add') {
    const { action: _a, ...row } = x;
    const { data, error } = await d.from('shop_offline_customers').insert({ ...row, shop_id: sid }).select('id').single();
    return done(error, { id: data?.id });
  }
  if (x.action === 'customer_update') {
    const { action: _a, id: cid, ...row } = x;
    return done((await d.from('shop_offline_customers').update(row).eq('id', cid).eq('shop_id', sid)).error);
  }
  if (x.action === 'customer_delete') return done((await d.from('shop_offline_customers').delete().eq('id', x.id).eq('shop_id', sid)).error);

  // ออเดอร์: ลูกค้าต้องเป็นของร้านนี้
  if ((x.action === 'order_add' || x.action === 'order_update') && x.customer_id) {
    const { data: c } = await d.from('shop_offline_customers').select('id').eq('id', x.customer_id).eq('shop_id', sid).maybeSingle();
    if (!c) return fail('ไม่พบลูกค้าคนนี้', 404);
  }
  if (x.action === 'order_add') {
    const { count, error: ce } = await d.from('shop_offline_orders').select('id', { count: 'exact', head: true }).eq('shop_id', sid).gte('created_at', `${thMonth()}-01T00:00:00+07:00`);
    if (ce) return fail(missing(ce) ? MISSING : 'บันทึกไม่สำเร็จ', 500);
    const over = overLimit(a.shop.plan, 'offline_orders', count ?? 0);
    if (over) return fail(over, 403);
    const { action: _a, ...row } = x;
    const { data, error } = await d.from('shop_offline_orders').insert({ ...row, shop_id: sid }).select('id').single();
    if (!error && data) await ledger(sid, a.shop.plan, data.id, row);
    return done(error);
  }
  if (x.action === 'order_update') {
    const { action: _a, id: oid, ...row } = x;
    const { data, error } = await d.from('shop_offline_orders').update(row).eq('id', oid).eq('shop_id', sid).select('id');
    if (!error && !data?.length) return fail('ไม่พบรายการ', 404);
    if (!error) await ledger(sid, a.shop.plan, oid, row);
    return done(error);
  }
  const { error } = await d.from('shop_offline_orders').delete().eq('id', x.id).eq('shop_id', sid);
  if (!error) await d.from('shop_ledger').delete().eq('shop_id', sid).eq('ref', ref(x.id));
  return done(error);
});
