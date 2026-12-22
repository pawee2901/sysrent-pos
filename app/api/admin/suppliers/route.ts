import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { can, featureMsg } from '@/lib/plan';
import { SUPPLIER_COLS, callSupplier, encKey, fulfillViaApi, plainKey, supplierBalance, supplierLog, type Supplier } from '@/lib/supplier';
import { audited } from '@/lib/audit';
import { MYMUAY_PRESET, asCall, isMymuay, mmByRef, mmOrder, mmProducts, newRef, type MmProduct } from '@/lib/mymuay';

const path = z.string().trim().max(80).regex(/^[\w.[\]-]*$/, 'ตำแหน่งใช้ได้แค่ a-z 0-9 _ . [ ]').default('');
const url = z.string().trim().max(500).default('');
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'), id: z.string().uuid().optional(),
    name: z.string().trim().min(1, 'ตั้งชื่อร้านส่ง').max(40),
    buy_url: z.string().trim().min(8, 'ใส่ URL สั่งซื้อ').max(500), method: z.enum(['POST', 'GET']), body_type: z.enum(['json', 'form']),
    headers: z.string().max(1000).default(''), body_tpl: z.string().max(2000).default(''),
    api_key: z.string().trim().max(500).default(''), clear_key: z.boolean().default(false),
    ok_path: path, ok_value: z.string().trim().max(80).default(''), account_path: path, error_path: path,
    balance_url: url, balance_path: path, active: z.boolean().default(true),
  }),
  z.object({ action: z.literal('delete'), id: z.string().uuid() }),
  z.object({ action: z.literal('balance'), id: z.string().uuid() }),
  z.object({ action: z.literal('test'), id: z.string().uuid(), code: z.string().trim().max(80).default(''), info: z.string().trim().max(300).default('') }),
  z.object({ action: z.literal('map'), option_id: z.string().uuid(), supplier_id: z.string().uuid().nullable(), api_code: z.string().trim().max(80).default('') }),
  z.object({ action: z.literal('retry'), item_id: z.string().uuid() }),
  z.object({ action: z.literal('mm_products'), id: z.string().uuid() }),
  z.object({
    action: z.literal('mm_import'), id: z.string().uuid(), markup: z.number().min(0).max(300).default(0), use_list: z.boolean().default(true),
    pick: z.array(z.string().max(80)).min(1, 'เลือกสินค้าอย่างน้อย 1 รายการ').max(5000),
  }),
]);

/** หมวดในร้านตามประเภทของ mymuay */
const CAT: Record<string, string> = { premium: 'แอปพรีเมียม', game: 'เติมเกม', cashcard: 'บัตรเงินสด', mobile: 'เติมเงินมือถือ', net: 'เติมเน็ต' };

/**
 * นำเข้าสินค้า mymuay → สินค้าแบบสั่งทำ + แพ็กเกจที่ผูก API ไว้แล้ว
 * นำเข้าซ้ำ = อัปเดตราคา / ชื่อ (จับคู่ด้วยรหัสแพ็กเกจ mymuay) · แพ็กเกจใหม่ = เพิ่ม · ไม่ลบของเดิม
 * ราคาขาย: ราคาหน้าเว็บ mymuay (use_list) หรือ ราคาทุน + markup %
 */
async function importMymuay(shopId: string, supplierId: string, prods: MmProduct[], markup: number, useList: boolean) {
  // เขียนเป็นชุด (สินค้าหลักพันรายการ ทีละแถว = เกินเวลา 504)
  const d = db();
  const out = { products: 0, added: 0, updated: 0 };
  // แพ็กเกจที่นำเข้าไว้แล้ว (Supabase ให้ทีละ 1000 แถว → ดึงเป็นหน้า)
  const byCode = new Map<string, { id: string; api_code: string; product_id: string }>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await d.from('shop_options').select('id, api_code, product_id, shop_products!inner(shop_id)').eq('shop_products.shop_id', shopId).eq('supplier_id', supplierId).order('id').range(from, from + 999);
    if (error) throw new Error('โหลดแพ็กเกจเดิมไม่สำเร็จ');
    for (const o of (data ?? []) as unknown as { id: string; api_code: string; product_id: string }[]) byCode.set(o.api_code, o);
    if ((data ?? []).length < 1000) break;
  }
  const price = (o: MmProduct['options'][number]) => Math.max(1, Math.ceil(useList ? Math.max(o.list_price, o.price) : o.price * (1 + markup / 100)));
  const cats = new Set<string>();
  const pRows: Record<string, unknown>[] = [];
  const oRows: Record<string, unknown>[] = [];
  for (const p of prods) {
    if (!p.options.length) continue;
    const cat = CAT[p.type] ?? 'เติมเกม';
    cats.add(cat);
    const known = p.options.map((o) => byCode.get(o.option_id)).find(Boolean);
    const productId = known?.product_id ?? randomUUID();
    pRows.push({
      id: productId, shop_id: shopId, name: p.name.slice(0, 80), category: cat, image: p.image ?? '', ask_info: p.target?.label ?? '', fulfillment: 'manual',
      ...(known ? {} : { description: `${cat} ${p.name} · ${p.type === 'premium' ? 'ระบบส่งรหัส / ข้อมูลการใช้งานให้' : 'ระบบเติมให้'}อัตโนมัติหลังชำระเงิน` }),
    });
    for (const [i, o] of p.options.entries()) {
      const had = byCode.get(o.option_id);
      oRows.push({ id: had?.id ?? randomUUID(), product_id: had?.product_id ?? productId, name: o.name.slice(0, 80), price: price(o), cost: o.price, sort: i, supplier_id: supplierId, api_code: o.option_id });
      if (had) out.updated++; else out.added++;
    }
  }
  // สินค้าเดิม: อัปเดตเฉพาะชื่อ / หมวด / รูป (ไม่ทับคำอธิบายที่ร้านแก้เอง) · สินค้าใหม่: ใส่คำอธิบายเริ่มต้น
  const groups = [pRows.filter((r) => !('description' in r)), pRows.filter((r) => 'description' in r)];
  for (const rows of groups) {
    for (let i = 0; i < rows.length; i += 300) {
      const { error } = await d.from('shop_products').upsert(rows.slice(i, i + 300), { onConflict: 'id' });
      if (error) { console.error('[mymuay] import products', error.message); throw new Error('บันทึกสินค้าไม่สำเร็จ'); }
    }
  }
  out.products = pRows.length;
  for (let i = 0; i < oRows.length; i += 500) {
    const { error } = await d.from('shop_options').upsert(oRows.slice(i, i + 500), { onConflict: 'id' });
    if (error) { console.error('[mymuay] import options', error.message); throw new Error('บันทึกแพ็กเกจไม่สำเร็จ'); }
  }
  // ใส่หมวดใหม่ต่อท้ายลำดับหมวดของร้าน
  const { data: sh } = await d.from('shops').select('categories').eq('id', shopId).maybeSingle();
  const now = ((sh?.categories ?? []) as string[]);
  const add = [...cats].filter((c) => !now.includes(c));
  if (add.length && now.length) await d.from('shops').update({ categories: [...now, ...add].slice(0, 40) }).eq('id', shopId);
  return out;
}

const notReady = (m: string) => /shop_supplier|supplier_id|api_code|api_status/.test(m);

/** หลังบ้าน → เชื่อม API ร้านส่ง: บันทึก / ลบ / เช็กยอด / ทดลองซื้อ / ผูกแพ็กเกจ / ส่งใหม่ */
async function handlePOST(req: Request) {
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const x = b.data;
  const a = await requireAdmin(x.action === 'retry' ? 'orders' : 'products');
  if ('res' in a) return a.res;
  // ตั้งค่าร้านส่งใหม่ = ต้องมีในแพ็ก · ส่งออเดอร์ที่ค้างใหม่ (retry) ทำได้เสมอ
  if (x.action !== 'retry' && !can(a.shop.plan, 'supplier')) return fail(featureMsg('supplier'), 403);
  const d = db(), shopId = a.shop.id;
  const own = async (id: string) => (await d.from('shop_suppliers').select(SUPPLIER_COLS).eq('id', id).eq('shop_id', shopId).maybeSingle()).data as Supplier | null;

  if (x.action === 'save') {
    if (x.body_type === 'json' && x.method === 'POST' && x.body_tpl.trim()) {
      const probe = x.body_tpl.replace(/\{\{\s*\w+\s*\}\}/g, '0');
      try { JSON.parse(probe); } catch { return fail('แม่แบบข้อมูลไม่ใช่ JSON ที่ถูกต้อง (ตรวจเครื่องหมาย " , { })'); }
    }
    const row: Record<string, unknown> = {
      name: x.name, buy_url: x.buy_url, method: x.method, body_type: x.body_type, headers: x.headers.trim(), body_tpl: x.body_tpl.trim(),
      ok_path: x.ok_path, ok_value: x.ok_value, account_path: x.account_path, error_path: x.error_path, balance_url: x.balance_url, balance_path: x.balance_path, active: x.active,
    };
    if (x.api_key) row.api_key = encKey(x.api_key); else if (x.clear_key || !x.id) row.api_key = '';
    const q = x.id ? d.from('shop_suppliers').update(row).eq('id', x.id).eq('shop_id', shopId).select('id') : d.from('shop_suppliers').insert({ ...row, shop_id: shopId }).select('id');
    const { data, error } = await q;
    if (error) return fail(notReady(error.message) ? 'ยังไม่ได้รัน SQL 0057_supplier_api.sql' : 'บันทึกไม่สำเร็จ', 500);
    return data?.length ? NextResponse.json({ ok: true, id: data[0].id }) : fail('ไม่พบร้านส่ง', 404);
  }
  if (x.action === 'delete') {
    const { data } = await d.from('shop_suppliers').delete().eq('id', x.id).eq('shop_id', shopId).select('id');
    return data?.length ? NextResponse.json({ ok: true }) : fail('ไม่พบร้านส่ง', 404);
  }
  if (x.action === 'balance') {
    const s = await own(x.id);
    if (!s) return fail('ไม่พบร้านส่ง', 404);
    const r = await supplierBalance(s);
    return NextResponse.json({ ok: true, result: r });
  }
  if (x.action === 'test') {
    const s = await own(x.id);
    if (!s) return fail('ไม่พบร้านส่ง', 404);
    let r = isMymuay(s) ? null : await callSupplier(s, { key: plainKey(s.api_key), code: x.code, qty: 1, order: 'TEST', info: x.info, user: 'test' });
    if (!r) {
      // mymuay: สั่งจริง แล้วถามผลอีกครั้งหลัง 6 วินาที (ส่วนใหญ่ยัง pending — ดูผลที่หลังบ้าน mymuay ได้)
      const ref = newRef(s.id);
      const o = await mmOrder(plainKey(s.api_key), x.code, x.info, ref);
      if (o.ok && o.data.order.status === 'pending') {
        await new Promise((ok) => setTimeout(ok, 6000));
        const again = await mmByRef(plainKey(s.api_key), ref);
        r = again.ok ? asCall(again, again.data.order.result?.text ?? `ส่งเข้าระบบแล้ว รอผล (pending) · เลขออเดอร์ mymuay ${again.data.order.order_code}`) : asCall(o, `ส่งเข้าระบบแล้ว รอผล · ${o.data.order.order_code}`);
        if (again.ok && again.data.order.status === 'failed') r = { ...r, ok: false, message: again.data.order.error ?? 'ไม่สำเร็จ' };
      } else r = o.ok ? (o.data.order.status === 'failed' ? { ...asCall(o), ok: false, message: o.data.order.error ?? 'ไม่สำเร็จ' } : asCall(o, o.data.order.result?.text ?? '')) : asCall(o);
    }
    await supplierLog(shopId, s.id, 'test', r);
    return NextResponse.json({ ok: true, result: { ok: r.ok, http: r.http, account: r.account, message: r.message, raw: r.raw.slice(0, 3000), ms: r.ms } });
  }
  if (x.action === 'mm_products' || x.action === 'mm_import') {
    const s = await own(x.id);
    if (!s || !isMymuay(s)) return fail('ไม่พบร้านส่ง mymuay', 404);
    const pr = await mmProducts(plainKey(s.api_key));
    if (!pr.ok) return fail(`mymuay: ${pr.message}`, 424);
    const all = pr.data.products ?? [];
    if (x.action === 'mm_products') return NextResponse.json({ ok: true, products: all });
    const pick = new Set(x.pick);
    try { return NextResponse.json({ ok: true, ...(await importMymuay(shopId, s.id, all.filter((p) => pick.has(p.id)), x.markup, x.use_list)) }); }
    catch (e) { return fail((e as Error).message || 'นำเข้าไม่สำเร็จ', 500); }
  }
  if (x.action === 'map') {
    const { data: opt } = await d.from('shop_options').select('id, shop_products!inner(shop_id)').eq('id', x.option_id).eq('shop_products.shop_id', shopId).maybeSingle();
    if (!opt) return fail('ไม่พบแพ็กเกจ', 404);
    if (x.supplier_id && !(await own(x.supplier_id))) return fail('ไม่พบร้านส่ง', 404);
    const { error } = await d.from('shop_options').update({ supplier_id: x.supplier_id, api_code: x.supplier_id ? x.api_code : '' }).eq('id', x.option_id);
    return error ? fail(notReady(error.message) ? 'ยังไม่ได้รัน SQL 0057_supplier_api.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  // retry: รายการที่ส่งผ่าน API ไม่สำเร็จ → ลองซื้อใหม่
  const { data: it } = await d.from('shop_order_items').select('id, order_id, api_status, status, shop_orders!inner(shop_id)').eq('id', x.item_id).eq('shop_orders.shop_id', shopId).maybeSingle();
  if (!it) return fail('ไม่พบรายการ', 404);
  if (it.status !== 'queued') return fail('รายการนี้ส่งของ / คืนเงินไปแล้ว', 409);
  if (it.api_status === 'calling') return fail('กำลังเรียก API อยู่ รอสักครู่', 409);
  if (it.api_status === 'waiting') return fail('ส่งไปที่ร้านส่งแล้ว กำลังรอผล (ปกติ 1-5 นาที)', 409);
  const r = await fulfillViaApi(shopId, it.order_id as string, { itemId: x.item_id, retry: it.api_status === 'fail' });
  if (r.waiting) return NextResponse.json({ ok: true, waiting: true });
  return r.sent ? NextResponse.json({ ok: true }) : fail(r.failed[0] ?? 'แพ็กเกจนี้ยังไม่ได้ผูก API ร้านส่ง', 424);
}

export const POST = audited('API ร้านส่ง', handlePOST);
