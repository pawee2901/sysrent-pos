import 'server-only';
import { db } from '@/lib/db';
import { can } from '@/lib/plan';

/** ชวนเพื่อน + แต้มสะสม (ตั้งที่หลังบ้าน → ลูกค้า → ชวนเพื่อน · แต้ม) */
export type Loyalty = {
  ref: { on: boolean; reward: number; friend: number; min: number };
  points: { on: boolean; per: number; worth: number; min: number };
};
export const DEFAULT_LOYALTY: Loyalty = {
  ref: { on: false, reward: 20, friend: 0, min: 50 },
  points: { on: false, per: 10, worth: 0.1, min: 100 },
};

const n = (v: unknown, d: number, lo: number, hi: number) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
export function parseLoyalty(v: unknown): Loyalty {
  const o = (v && typeof v === 'object' ? v : {}) as { ref?: Record<string, unknown>; points?: Record<string, unknown> };
  const r = o.ref ?? {}, p = o.points ?? {}, D = DEFAULT_LOYALTY;
  return {
    ref: { on: r.on === true, reward: n(r.reward, D.ref.reward, 0, 10000), friend: n(r.friend, D.ref.friend, 0, 10000), min: n(r.min, D.ref.min, 0, 100000) },
    points: { on: p.on === true, per: n(p.per, D.points.per, 1, 10000), worth: n(p.worth, D.points.worth, 0.01, 100), min: Math.round(n(p.min, D.points.min, 1, 1000000)) },
  };
}

/**
 * ตั้งค่าของร้าน · ยังไม่รัน 0065 = ปิดทั้งหมด (ready = false)
 * allowed = แพ็กของร้านมีระบบนี้ · ไม่มี = ปิดทั้งชวนเพื่อนและแต้ม (ค่าที่ตั้งไว้ยังเก็บอยู่ อัปเกรดแล้วกลับมาใช้ได้)
 */
export async function shopLoyalty(shopId: string): Promise<Loyalty & { ready: boolean; allowed: boolean }> {
  const { data, error } = await db().from('shops').select('loyalty, plan').eq('id', shopId).maybeSingle();
  if (error) return { ...DEFAULT_LOYALTY, ready: false, allowed: true };
  const cfg = parseLoyalty(data?.loyalty), allowed = can(data?.plan as string, 'loyalty');
  return allowed ? { ...cfg, ready: true, allowed } : { ref: { ...cfg.ref, on: false }, points: { ...cfg.points, on: false }, ready: true, allowed };
}

/** ชื่อผู้ใช้ในลิงก์ชวน → id ลูกค้าในร้าน */
export const REF_COOKIE = 'inv';   // ?ref= กับคุกกี้ ref ใช้กับระบบตัวแทนแล้ว
export async function referrerId(shopId: string, username: string | undefined): Promise<string | null> {
  const u = (username ?? '').toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(u)) return null;
  const { data } = await db().from('shop_customers').select('id, blocked').eq('shop_id', shopId).eq('username', u).maybeSingle();
  return data && !data.blocked ? (data.id as string) : null;
}

/** ออเดอร์จ่ายแล้ว → ให้แต้ม + รางวัลชวนเพื่อน (เรียกซ้ำได้ ไม่ให้ซ้ำ) */
export async function rewardPaid(shopId: string, orderId: string) {
  const cfg = await shopLoyalty(shopId);
  if (!cfg.ready || (!cfg.points.on && !cfg.ref.on)) return;
  const d = db();
  const { data: o } = await d.from('shop_orders').select('id, code, total, customer_id, paid_at').eq('id', orderId).eq('shop_id', shopId).maybeSingle();
  if (!o?.paid_at || !o.customer_id) return;
  const total = Number(o.total);

  if (cfg.points.on) {
    const pts = Math.floor(total / cfg.points.per);
    if (pts > 0) {
      const { error } = await d.rpc('shop_points_add', { p_shop: shopId, p_customer: o.customer_id, p_delta: pts, p_kind: 'earn', p_ref: o.id, p_note: `ซื้อสินค้า #${o.code}` });
      if (error) console.error('[loyalty] earn', error.message);
    }
  }

  if (cfg.ref.on && total >= cfg.ref.min && (cfg.ref.reward > 0 || cfg.ref.friend > 0)) {
    const { data: c } = await d.from('shop_customers').select('referred_by').eq('id', o.customer_id).maybeSingle();
    const by = c?.referred_by as string | null | undefined;
    if (!by || by === o.customer_id) return;
    // จองสิทธิ์ก่อนจ่าย (referred_id unique) = ไม่จ่ายรางวัลซ้ำ
    const { error } = await d.from('shop_referrals').insert({ shop_id: shopId, referrer_id: by, referred_id: o.customer_id, order_id: o.id, reward: cfg.ref.reward, friend_reward: cfg.ref.friend });
    if (error) { if (error.code !== '23505') console.error('[loyalty] referral', error.message); return; }
    const { data: friend } = await d.from('shop_customers').select('username').eq('id', o.customer_id).maybeSingle();
    if (cfg.ref.reward > 0) {
      const r = await d.rpc('shop_adjust_balance', { p_shop: shopId, p_customer: by, p_amount: cfg.ref.reward, p_note: `รางวัลชวนเพื่อน @${friend?.username ?? ''}` });
      if (r.error) console.error('[loyalty] reward', r.error.message);
    }
    if (cfg.ref.friend > 0) {
      const r = await d.rpc('shop_adjust_balance', { p_shop: shopId, p_customer: o.customer_id, p_amount: cfg.ref.friend, p_note: 'รางวัลสมัครผ่านลิงก์ชวนเพื่อน' });
      if (r.error) console.error('[loyalty] friend', r.error.message);
    }
  }
}

/** คืนเงินรายการ → หักแต้มที่ได้จากรายการนั้นคืน (แต้มเหลือไม่พอ = เหลือ 0) */
export async function reversePoints(shopId: string, itemId: string) {
  const cfg = await shopLoyalty(shopId);
  if (!cfg.ready) return;
  const d = db();
  const { data: it } = await d.from('shop_order_items').select('total, shop_orders!inner(id, code, shop_id, customer_id)').eq('id', itemId).eq('shop_orders.shop_id', shopId).maybeSingle();
  const o = (it as unknown as { total: number; shop_orders: { id: string; code: string; customer_id: string } } | null);
  if (!o) return;
  // คิดจากแต้มที่ได้จริงตอนซื้อ (ไม่ใช่ค่าตั้งปัจจุบัน) · ไม่เคยได้แต้มจากออเดอร์นี้ = ไม่หัก
  const { data: earn } = await d.from('shop_point_tx').select('delta').eq('customer_id', o.shop_orders.customer_id).eq('ref_id', o.shop_orders.id).eq('kind', 'earn').maybeSingle();
  if (!earn) return;
  const { data: ord } = await d.from('shop_orders').select('total').eq('id', o.shop_orders.id).maybeSingle();
  const share = Number(ord?.total) > 0 ? Number(o.total) / Number(ord!.total) : 1;
  const pts = Math.min(Number(earn.delta), Math.ceil(Number(earn.delta) * share));
  if (pts <= 0) return;
  const { error } = await d.rpc('shop_points_add', { p_shop: shopId, p_customer: o.shop_orders.customer_id, p_delta: -pts, p_kind: 'refund', p_ref: o.shop_orders.id, p_note: `คืนเงิน #${o.shop_orders.code}` });
  if (error) console.error('[loyalty] reverse', error.message);
}
