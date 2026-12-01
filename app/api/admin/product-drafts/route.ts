import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { adminKind, getCustomer } from '@/lib/auth';

const key = z.string().trim().min(1).max(60);
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('save'), key, data: z.record(z.string(), z.unknown()) }),
  z.object({ action: z.literal('delete'), key }),
]);
const MAX = 50;

/** แบบร่างสินค้าของร้าน (ทุกคนในทีมที่เข้าเมนูสินค้าได้เห็นร่วมกัน) · ยังไม่รัน 0066 = ready: false → หน้าเว็บเก็บในเครื่องแทน */
export async function POST(req: Request) {
  const a = await requireAdmin('products');
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const d = db();
  const sid = a.shop.id;
  const x = b.data;
  const missing = (m?: string) => !!m && /shop_product_drafts/.test(m);

  if (x.action === 'list') {
    const { data, error } = await d.from('shop_product_drafts').select('key, data, author, updated_at').eq('shop_id', sid).order('updated_at', { ascending: false }).limit(MAX);
    if (error) return missing(error.message) ? NextResponse.json({ ok: true, ready: false, drafts: [] }) : fail('โหลดแบบร่างไม่สำเร็จ', 500);
    return NextResponse.json({ ok: true, ready: true, drafts: data ?? [] });
  }
  if (x.action === 'delete') {
    const { error } = await d.from('shop_product_drafts').delete().eq('shop_id', sid).eq('key', x.key);
    return error ? (missing(error.message) ? NextResponse.json({ ok: true, ready: false }) : fail('ลบแบบร่างไม่สำเร็จ', 500)) : NextResponse.json({ ok: true, ready: true });
  }
  if (JSON.stringify(x.data).length > 200_000) return fail('แบบร่างยาวเกินไป');
  const me = (await adminKind()) === 'owner' ? null : await getCustomer();
  const author = me ? `@${me.username}` : 'เจ้าของร้าน';
  const { count } = await d.from('shop_product_drafts').select('id', { count: 'exact', head: true }).eq('shop_id', sid).neq('key', x.key);
  if ((count ?? 0) >= MAX) return fail(`เก็บแบบร่างได้สูงสุด ${MAX} รายการ · ลบอันที่ไม่ใช้ก่อน`);
  const { error } = await d.from('shop_product_drafts').upsert({ shop_id: sid, key: x.key, data: x.data, author, updated_at: new Date().toISOString() }, { onConflict: 'shop_id,key' });
  if (error) return missing(error.message) ? NextResponse.json({ ok: true, ready: false }) : fail('บันทึกแบบร่างไม่สำเร็จ', 500);
  return NextResponse.json({ ok: true, ready: true, author });
}
