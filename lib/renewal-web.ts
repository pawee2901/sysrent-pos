import 'server-only';
import { db } from '@/lib/db';
import { notifyRenewal } from '@/lib/notify';
import { LINK_CODE_RE, dayTh, daysLeft, deadlineOf, feeOf, renewSettings, renewalChoices, type Choice, type RenewalRow } from '@/lib/renewals';
import type { Shop } from '@/lib/shop';

/** ต่อเมลในเว็บร้าน (0063): ลูกค้าผูกรายการด้วยรหัสจากร้าน → เห็นวันหมด → ต่อด้วยกระเป๋าเงิน */
export type WebRenewal = {
  id: string; email: string; fam: string; expires: string; expiresTh: string; left: number; deadlineTh: string;
  fee: number; feeWhy: string; removed: boolean; choices: Choice[];
};

/** รายการต่อเมลที่ผูกกับบัญชีนี้ · ยังไม่รัน 0063 = null */
export async function myRenewals(shopId: string, customerId: string): Promise<WebRenewal[] | null> {
  const { data, error } = await db().from('shop_renewals').select('*').eq('shop_id', shopId).eq('customer_id', customerId).eq('status', 'active').order('expires_on');
  if (error) return null;
  const st = await renewSettings(shopId);
  const rows = (data ?? []) as RenewalRow[];
  return Promise.all(rows.map(async (r) => {
    const { fee, why } = feeOf(r, st);
    return {
      id: r.id, email: r.customer_email, fam: r.fam_email, expires: r.expires_on, expiresTh: dayTh(r.expires_on), left: daysLeft(r.expires_on),
      deadlineTh: dayTh(deadlineOf(r, st)), fee, feeWhy: why, removed: Boolean(r.removed_at), choices: await renewalChoices(shopId, r.option_id),
    };
  }));
}

/** ผูกรายการต่อเมลกับบัญชี ด้วยรหัส R12345 (รหัสเดียวกับที่ใช้ผูก LINE) */
export async function linkRenewal(shopId: string, customerId: string, code: string): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const c = code.trim().toUpperCase();
  if (!LINK_CODE_RE.test(c)) return { ok: false, error: 'รหัสต้องเป็นแบบ R ตามด้วยตัวเลข 5 หลัก เช่น R48213' };
  const d = db();
  const { data: r, error } = await d.from('shop_renewals').select('id, customer_email, customer_id, status').eq('shop_id', shopId).eq('link_code', c).maybeSingle();
  if (error) return { ok: false, error: /customer_id/.test(error.message) ? 'ร้านยังไม่เปิดต่อเมลในเว็บ (ยังไม่ได้รัน SQL 0063)' : 'ผูกไม่สำเร็จ' };
  if (!r || r.status !== 'active') return { ok: false, error: 'ไม่พบรหัสนี้ กรุณาตรวจรหัสจากร้านอีกครั้ง' };
  if (r.customer_id && r.customer_id !== customerId) return { ok: false, error: 'รหัสนี้ผูกกับบัญชีอื่นแล้ว กรุณาติดต่อร้าน' };
  const { error: e2 } = await d.from('shop_renewals').update({ customer_id: customerId }).eq('id', r.id);
  return e2 ? { ok: false, error: 'ผูกไม่สำเร็จ' } : { ok: true, email: r.customer_email };
}

/** ต่อด้วยกระเป๋าเงิน: ราคา = แพ็กเกจที่เลือก + ค่าต่อช้า/ต่อหลังลบเมล (คิดที่เซิร์ฟเวอร์) · หักเงิน + ต่อวันในคำสั่งเดียว */
export async function renewByWallet(shop: Pick<Shop, 'id' | 'name'>, customer: { id: string; username: string }, renewalId: string, optionId: string): Promise<{ ok: true; until: string } | { ok: false; error: string; need?: number }> {
  const d = db();
  const { data: rr } = await d.from('shop_renewals').select('*').eq('id', renewalId).eq('shop_id', shop.id).eq('customer_id', customer.id).eq('status', 'active').maybeSingle();
  const r = rr as RenewalRow | null;
  if (!r) return { ok: false, error: 'ไม่พบรายการต่อเมลนี้' };
  const [choices, st] = await Promise.all([renewalChoices(shop.id, r.option_id), renewSettings(shop.id)]);
  const c = choices.find((x) => x.id === optionId);
  if (!c) return { ok: false, error: 'แพ็กเกจนี้ใช้ต่อไม่ได้แล้ว กรุณาเลือกใหม่' };
  const { fee } = feeOf(r, st);
  const amount = Math.round((c.price + fee) * 100) / 100;
  const label = `${c.product} · ${c.name}`;
  const { data: until, error } = await d.rpc('shop_renewal_wallet', { p_shop: shop.id, p_customer: customer.id, p_renewal: r.id, p_option: c.id, p_amount: amount, p_fee: fee, p_label: label });
  if (error || !until) {
    if (/INSUFFICIENT/.test(error?.message ?? '')) {
      const { data: me } = await d.from('shop_customers').select('balance').eq('id', customer.id).maybeSingle();
      return { ok: false, error: 'ยอดในกระเป๋าเงินไม่พอ', need: Math.max(0, Math.round((amount - Number(me?.balance ?? 0)) * 100) / 100) };
    }
    if (/shop_renewal_wallet/.test(error?.message ?? '')) return { ok: false, error: 'ร้านยังไม่เปิดต่อเมลในเว็บ (ยังไม่ได้รัน SQL 0063)' };
    console.error('[renew web]', error?.message);
    return { ok: false, error: 'ต่อไม่สำเร็จ กรุณาลองใหม่' };
  }
  const lines = [`@${customer.username} · ${r.customer_email}`, ...(r.fam_email ? [`fam: ${r.fam_email}`] : []), `${label} · ฿${amount} (กระเป๋าเงิน)`, `ใช้ได้ถึง ${dayTh(String(until))}`];
  if (r.removed_at) await notifyRenewal(shop, '➕ ลูกค้าต่อหลังลบเมล (เว็บ) — เพิ่มเมลกลับเข้า fam', [...lines, '⚠️ ระบบต่อวันให้แล้ว แต่ต้องเพิ่มเมลกลับเข้า fam เอง'], 0xf59e0b);
  else await notifyRenewal(shop, '🔁 ลูกค้าต่อเมลแล้ว (เว็บ)', lines, 0x22c55e);
  return { ok: true, until: dayTh(String(until)) };
}
