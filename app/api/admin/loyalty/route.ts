import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { audited } from '@/lib/audit';
import { can, featureMsg } from '@/lib/plan';

const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    ref: z.object({ on: z.boolean(), reward: z.number().min(0).max(10000), friend: z.number().min(0).max(10000), min: z.number().min(0).max(100000) }),
    points: z.object({ on: z.boolean(), per: z.number().min(1).max(10000), worth: z.number().min(0.01).max(100), min: z.number().int().min(1).max(1_000_000) }),
  }),
  // แอดมินเพิ่ม / หักแต้มลูกค้าเอง
  z.object({ action: z.literal('adjust'), username: z.string().trim().toLowerCase().min(3).max(20), delta: z.number().int().min(-1_000_000).max(1_000_000).refine((v) => v !== 0, 'ใส่จำนวนแต้ม'), note: z.string().trim().max(120).default('') }),
]);

/** ชวนเพื่อน · แต้มสะสม (หลังบ้าน) */
export const POST = audited('ชวนเพื่อน · แต้ม', async (req: Request) => {
  const a = await requireAdmin('customers');
  if ('res' in a) return a.res;
  if (!can(a.shop.plan, 'loyalty')) return fail(featureMsg('loyalty'), 403);
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const d = db(), x = b.data;
  if (x.action === 'save') {
    const { error } = await d.from('shops').update({ loyalty: { ref: x.ref, points: x.points } }).eq('id', a.shop.id);
    if (error) return fail(/loyalty/.test(error.message) ? 'ต้องรัน SQL 0065_growth.sql ใน Supabase ก่อน' : 'บันทึกไม่สำเร็จ', 500);
    return NextResponse.json({ ok: true });
  }
  const { data: c } = await d.from('shop_customers').select('id').eq('shop_id', a.shop.id).eq('username', x.username).maybeSingle();
  if (!c) return fail(`ไม่พบลูกค้า @${x.username}`, 404);
  const { data, error } = await d.rpc('shop_points_add', { p_shop: a.shop.id, p_customer: c.id, p_delta: x.delta, p_kind: 'adjust', p_ref: null, p_note: x.note || (x.delta > 0 ? 'ร้านเพิ่มแต้มให้' : 'ร้านหักแต้ม') });
  if (error) return fail('ปรับแต้มไม่สำเร็จ', 500);
  return NextResponse.json({ ok: true, points: Number(data ?? 0) });
});
