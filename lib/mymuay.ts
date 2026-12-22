import 'server-only';
import { setDefaultResultOrder } from 'node:dns';
import { db } from '@/lib/db';
import type { CallResult, Supplier } from '@/lib/supplier';

/**
 * ร้านส่ง mymuay (API v1: https://mymuay.com/api-docs) — แอปพรีเมียม · เติมเกม · บัตรเงินสด · เติมเงินมือถือ · เติมเน็ต
 * ร้านส่งที่ URL สั่งซื้อเป็นของ mymuay = ใช้ทางนี้แทนแบบกรอกเอง
 * สั่ง → ได้ pending (ตัดเงินที่ mymuay แล้ว) → ผลมาภายหลัง: webhook / cron ทุก 1 นาที / เปิดหน้าออเดอร์ → ถามผลด้วย ref → ส่งของ
 * ไม่สำเร็จ = mymuay คืนเงินเข้ากระเป๋าร้านแล้ว → รายการขึ้น "ส่งไม่สำเร็จ" ให้แอดมินกดลองใหม่ / คืนเงินลูกค้า
 */
// ออกด้วย IPv4: mymuay ล็อก key ตาม IP เครื่อง (72.60.195.43) — ถ้าออกด้วย IPv6 จะโดน IP_NOT_ALLOWED
setDefaultResultOrder('ipv4first');
export const MYMUAY_BASE = (process.env.MYMUAY_API_URL || 'https://mymuay.com/api/v1').replace(/\/+$/, '');
const HOST = new URL(MYMUAY_BASE).host;
export const isMymuay = (s: Pick<Supplier, 'buy_url'>) => { try { return new URL(s.buy_url).host === HOST; } catch { return false; } };
/** ค่าตั้งต้นตอนเพิ่มร้านส่ง mymuay (กรอกแค่ชื่อ + คีย์) */
export const MYMUAY_PRESET = { buy_url: `${MYMUAY_BASE}/orders`, method: 'POST', body_type: 'json', headers: 'Authorization: Bearer {{key}}', balance_url: `${MYMUAY_BASE}/balance`, balance_path: 'balance' } as const;

export type MmOrder = { order_code: string; ref: string | null; status: 'pending' | 'success' | 'failed'; product: string; price: number; result: { text: string } | null; error: string | null };
export type MmProduct = { id: string; name: string; type: string; image: string | null; target: { label: string; pattern: string | null } | null; options: { option_id: string; name: string; price: number; list_price: number; stock?: number | null }[] };
type Res<T> = { ok: true; data: T; http: number; raw: string; ms: number } | { ok: false; code: string; message: string; http: number | null; raw: string; ms: number };

async function call<T>(key: string, path: string, init: { method?: 'GET' | 'POST'; body?: unknown } = {}): Promise<Res<T>> {
  const t0 = Date.now();
  let r: Response;
  try {
    r = await fetch(MYMUAY_BASE + path, {
      method: init.method ?? 'GET', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(25_000),
      headers: { Authorization: `Bearer ${key}`, Accept: 'application/json', 'User-Agent': 'SysRentShop/1.0', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body ? JSON.stringify(init.body) : undefined,
    });
  } catch (e) {
    return { ok: false, code: 'NETWORK', message: (e as Error).name === 'TimeoutError' ? 'mymuay ตอบช้าเกิน 25 วินาที' : 'ต่อ mymuay ไม่ได้', http: null, raw: '', ms: Date.now() - t0 };
  }
  // รายการสินค้าทั้งหมดยาวหลายแสนตัวอักษร: parse ทั้งก้อน · เก็บ raw (ไว้ใน log) แค่ช่วงต้น
  const text = await r.text().catch(() => '');
  const raw = text.slice(0, 20_000);
  let j: unknown = null;
  try { j = JSON.parse(text); } catch { /* ไม่ใช่ JSON */ }
  const ms = Date.now() - t0;
  if (r.ok && j) return { ok: true, data: j as T, http: r.status, raw, ms };
  const err = (j as { error?: { code?: string; message?: string } } | null)?.error;
  return { ok: false, code: err?.code ?? `HTTP_${r.status}`, message: err?.message ?? `mymuay ตอบ HTTP ${r.status}`, http: r.status, raw, ms };
}

export const mmBalance = (key: string) => call<{ balance: number }>(key, '/balance');
export const mmProducts = (key: string) => call<{ products: MmProduct[] }>(key, '/products');
export const mmOrder = (key: string, optionId: string, target: string, ref: string) => call<{ order: MmOrder }>(key, '/orders', { method: 'POST', body: { option_id: optionId, target, ref } });
export const mmByRef = (key: string, ref: string) => call<{ order: MmOrder }>(key, `/orders?ref=${encodeURIComponent(ref)}`);

/** ผลสำหรับ log / ปุ่มทดลอง (รูปเดียวกับร้านส่งแบบกรอกเอง) */
export const asCall = (r: Res<unknown>, account = ''): CallResult => ({ ok: r.ok, http: r.http, account, message: r.ok ? '' : r.message, raw: r.raw, ms: r.ms });

/** เลขอ้างอิงใหม่ต่อการสั่ง 1 ครั้ง (ลองใหม่ = เลขใหม่ · ยิงซ้ำด้วยเลขเดิม mymuay ไม่ตัดเงินซ้ำ) */
export const newRef = (itemId: string) => `ss${itemId.replace(/-/g, '')}${Date.now().toString(36)}`;

/** ผลของออเดอร์ mymuay → ทำกับรายการในร้าน: ส่งของ / ไม่สำเร็จ / รอต่อ */
async function settle(shopId: string, itemId: string, supName: string, o: MmOrder): Promise<'sent' | 'fail' | 'waiting'> {
  const d = db();
  if (o.status === 'success') {
    const text = o.result?.text?.trim() || `เติมสำเร็จ · ${o.product} · เลขออเดอร์ ${o.order_code}`;
    const { error } = await d.rpc('shop_deliver_item', { p_shop: shopId, p_item: itemId, p_content: text });
    await d.from('shop_order_items').update({ api_status: error ? 'fail' : 'ok', api_note: error ? `${supName} เติมสำเร็จแล้ว แต่บันทึกส่งของไม่สำเร็จ — ${text}`.slice(0, 300) : supName }).eq('id', itemId).eq('api_status', 'waiting');
    return error ? 'fail' : 'sent';
  }
  if (o.status === 'failed') {
    await d.from('shop_order_items').update({ api_status: 'fail', api_note: `${supName}: ${o.error || 'ทำรายการไม่สำเร็จ'} (คืนเงินเข้ากระเป๋า mymuay แล้ว)`.slice(0, 300) }).eq('id', itemId).eq('api_status', 'waiting');
    return 'fail';
  }
  return 'waiting';
}

/** สั่งซื้อ 1 รายการ (จองรายการแล้ว) → คืนผลแบบเดียวกับร้านส่งแบบกรอกเอง */
export async function mmBuy(shopId: string, s: Supplier, key: string, it: { id: string; qty: number }, code: string, info: string): Promise<{ r: CallResult; state: 'sent' | 'fail' | 'waiting' }> {
  const d = db();
  const fail = async (message: string, r?: CallResult) => {
    await d.from('shop_order_items').update({ api_status: 'fail', api_note: `${s.name}: ${message}`.slice(0, 300) }).eq('id', it.id);
    return { r: r ?? { ok: false, http: null, account: '', message, raw: '', ms: 0 }, state: 'fail' as const };
  };
  if (it.qty !== 1) return fail('mymuay สั่งได้ครั้งละ 1 ชิ้น — รายการนี้สั่งหลายชิ้น กรุณาส่งเอง');
  const ref = newRef(it.id);
  const { error: refErr } = await d.from('shop_order_items').update({ api_status: 'waiting', api_ref: ref }).eq('id', it.id).eq('api_status', 'calling');
  if (refErr) return fail(/api_ref|api_status/.test(refErr.message) ? 'ยังไม่ได้รัน SQL 0073_mymuay_supplier.sql' : 'บันทึกรายการไม่สำเร็จ');
  const res = await mmOrder(key, code, info.trim(), ref);
  if (!res.ok) {
    // ไม่รู้ผล (เน็ตหลุด / ระบบ mymuay ล่ม) = อาจตัดเงินไปแล้ว → รอถามผลด้วย ref · ตอบ error ชัดเจน = ไม่ได้ตัดเงิน
    if (res.http === null || res.http >= 500) return { r: asCall(res), state: 'waiting' };
    return fail(res.message, asCall(res));
  }
  const state = await settle(shopId, it.id, s.name, res.data.order);
  return { r: asCall(res, res.data.order.result?.text ?? `pending · ${res.data.order.order_code}`), state };
}

/**
 * ถามผลรายการที่รอ mymuay อยู่ (ของร้านเดียว / ทุกร้าน · จำกัดเฉพาะรายการ) → ส่งของ / ไม่สำเร็จ
 * เรียกจาก: webhook · cron ทุก 1 นาที · เปิดหน้าออเดอร์
 */
export async function mmSync(opts: { shopId?: string; itemIds?: string[]; ref?: string } = {}): Promise<{ checked: number; sent: number; failed: number }> {
  const out = { checked: 0, sent: 0, failed: 0 };
  const d = db();
  let q = d.from('shop_order_items').select('id, api_ref, updated_at, option_id, shop_orders!inner(shop_id)').eq('api_status', 'waiting').eq('status', 'queued').not('api_ref', 'is', null).limit(50);
  if (opts.shopId) q = q.eq('shop_orders.shop_id', opts.shopId);
  if (opts.itemIds) q = q.in('id', opts.itemIds.length ? opts.itemIds : ['00000000-0000-0000-0000-000000000000']);
  if (opts.ref) q = q.eq('api_ref', opts.ref);
  const { data: items, error } = await q;
  if (error || !items?.length) return out;
  type W = { id: string; api_ref: string; updated_at: string; option_id: string; shop_orders: { shop_id: string } };
  const rows = items as unknown as W[];
  const { data: opts2 } = await d.from('shop_options').select('id, supplier_id').in('id', [...new Set(rows.map((r) => r.option_id))]);
  const supOf = new Map(((opts2 ?? []) as { id: string; supplier_id: string | null }[]).map((o) => [o.id, o.supplier_id]));
  const { SUPPLIER_COLS, plainKey } = await import('@/lib/supplier');
  const { data: sups } = await d.from('shop_suppliers').select(SUPPLIER_COLS).in('id', [...new Set([...supOf.values()].filter(Boolean) as string[])]);
  const supById = new Map(((sups ?? []) as Supplier[]).map((s) => [s.id, s]));
  for (const it of rows) {
    const s = supById.get(supOf.get(it.option_id) ?? '');
    if (!s || !isMymuay(s)) continue;
    out.checked++;
    const r = await mmByRef(plainKey(s.api_key), it.api_ref);
    if (!r.ok) {
      // mymuay ไม่มีออเดอร์นี้ (สั่งไม่ถึง) และผ่านมาเกิน 3 นาทีแล้ว → ไม่สำเร็จ ให้แอดมินลองใหม่
      if (r.code === 'ORDER_NOT_FOUND' && Date.now() - new Date(it.updated_at).getTime() > 3 * 60_000) {
        await d.from('shop_order_items').update({ api_status: 'fail', api_note: `${s.name}: สั่งไม่ถึง mymuay (ไม่ได้ตัดเงิน) — กดลองใหม่ได้` }).eq('id', it.id).eq('api_status', 'waiting');
        out.failed++;
      }
      continue;
    }
    const st = await settle(it.shop_orders.shop_id, it.id, s.name, r.data.order);
    if (st === 'sent') out.sent++; else if (st === 'fail') out.failed++;
  }
  return out;
}

/** ถามผลแบบไม่ให้หน้าเว็บช้า: รอไม่เกิน ms แล้วไปต่อ · ร้านเดียวกันถามได้ทุก 15 วินาที (ที่เหลือ cron ทุก 1 นาทีทำให้) */
const lastQuick = new Map<string, number>();
export async function mmSyncQuick(opts: Parameters<typeof mmSync>[0] & { shopId: string }, ms = 4000) {
  const k = opts.shopId;
  if (Date.now() - (lastQuick.get(k) ?? 0) < 15_000) return;
  lastQuick.set(k, Date.now());
  await Promise.race([mmSync(opts).catch((e) => console.error('[mymuay] sync', e)), new Promise((r) => setTimeout(r, ms))]);
}
