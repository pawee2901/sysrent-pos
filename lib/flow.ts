/**
 * ขั้นตอนสมัคร · สั่งซื้อของร้าน (shops.flow · 0062) — ใช้ได้ทั้งเซิร์ฟเวอร์และหน้าเว็บ
 * guest = ลูกค้าซื้อได้เลยไม่ต้องสมัคร (ระบบสร้างบัญชีชั่วคราว guest_xxxxxxxx ให้เอง ตั้งชื่อ/รหัสทีหลังได้)
 * contact / email = ช่องตอนสมัคร · after = หน้าที่ไปหลังล็อกอิน / สมัคร
 */
export type FieldMode = 'off' | 'optional' | 'required';
export type Flow = { guest: boolean; contact: FieldMode; email: FieldMode; after: string };
export const DEFAULT_FLOW: Flow = { guest: false, contact: 'optional', email: 'optional', after: '' };

/** หน้าที่ไปหลังล็อกอิน: '' = หน้าแรก · /#cat = สินค้าทั้งหมด · /?c=หมวด#cat · /s/หน้า */
export const AFTER_RE = /^(\/#cat|\/\?c=[^#\s]{1,160}#cat|\/s\/[a-z0-9][a-z0-9-]{0,39})?$/;
export const GUEST_PREFIX = 'guest_';
export const isGuest = (username: string) => username.startsWith(GUEST_PREFIX);

const mode = (v: unknown, d: FieldMode): FieldMode => (v === 'off' || v === 'optional' || v === 'required' ? v : d);
export function parseFlow(raw: unknown): Flow {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const after = typeof o.after === 'string' && AFTER_RE.test(o.after) ? o.after : '';
  return { guest: o.guest === true, contact: mode(o.contact, 'optional'), email: mode(o.email, 'optional'), after };
}
