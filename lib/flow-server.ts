import 'server-only';
import { randomBytes } from 'crypto';
import { db } from '@/lib/db';
import { getShop } from '@/lib/shop';
import { clientIp, hashPassword, loginFailed, loginLocked, startSession, type Customer } from '@/lib/auth';
import { DEFAULT_FLOW, GUEST_PREFIX, parseFlow, type Flow } from '@/lib/flow';

/** ขั้นตอนสมัคร · สั่งซื้อของร้าน (ยังไม่รัน 0062 = ค่าเดิม) */
export async function shopFlow(shopId: string): Promise<Flow> {
  const { data, error } = await db().from('shops').select('flow').eq('id', shopId).maybeSingle();
  return error ? DEFAULT_FLOW : parseFlow(data?.flow);
}

/**
 * ซื้อได้เลยไม่ต้องสมัคร: สร้างบัญชีชั่วคราวให้ผู้ที่ยังไม่ล็อกอิน + เปิด session (ประวัติการซื้อ / รับรหัส ใช้ได้ตามปกติ)
 * จำกัด 5 บัญชีต่อ IP ต่อ 15 นาที กันสร้างบัญชีขยะ · ร้านไม่เปิด = null
 */
export async function guestCustomer(): Promise<{ me: Customer } | { error: string; status: number } | null> {
  const shop = await getShop();
  if (!shop || !(await shopFlow(shop.id)).guest) return null;
  const ip = await clientIp();
  const keys = [`${shop.id}:guest:${ip}`];
  if (await loginLocked(keys)) return { error: 'สั่งซื้อแบบไม่สมัครถี่เกินไป กรุณารอสักครู่ หรือสมัครสมาชิก', status: 429 };
  const d = db();
  for (let i = 0; i < 4; i++) {
    const username = GUEST_PREFIX + randomBytes(6).toString('hex').slice(0, 8);
    const { data, error } = await d.from('shop_customers').insert({ shop_id: shop.id, username, pass_hash: await hashPassword(randomBytes(24).toString('base64url')), contact: '' }).select('id').single();
    if (error?.code === '23505') continue;
    if (error || !data) return { error: 'สร้างบัญชีไม่สำเร็จ กรุณาลองใหม่', status: 500 };
    await loginFailed(keys); // นับจำนวนบัญชีชั่วคราวต่อ IP (ครบ 5 = พัก 15 นาที)
    await startSession(shop.id, data.id, 90);
    return { me: { id: data.id, username, contact: '', balance: 0 } };
  }
  return { error: 'สร้างบัญชีไม่สำเร็จ กรุณาลองใหม่', status: 500 };
}
