/* =============================================================
   แพ็กเกจร้าน 5 ระดับ: ฿99 · ฿175 · ฿299 · ฿399 · ฿599 (ตั้งแต่ 2026-12)
   ร้านเก่า (plan = starter / pro / max · ฿310 ทุกฟังก์ชัน) ได้ครบเท่าแพ็ก ฿599 ต่อไป
   ระบบหลัก (หน้าร้าน · ส่งอัตโนมัติ · ตรวจสลิป · กระเป๋าเงิน) ทุกแพ็กได้เหมือนกัน
   ตรวจสลิปไม่มีโควตาฟรี จ่ายตามจริงครั้งละ ฿0.30 ตัดจากกระเป๋า SysRent (shops.slip_overage)
   SQL ตัวแทนราคาส่งใน shop_create_order เช็ก plan in ('pro','max','p399','p599') — ดู 0071_agents_p399.sql
   ใช้ได้ทั้งฝั่งเซิร์ฟเวอร์และหน้าเว็บ (ไม่มีข้อมูลลับ)
   ============================================================= */

export type Tier = 'p99' | 'p175' | 'p299' | 'p399' | 'p599';
export type Legacy = 'starter' | 'pro' | 'max';
export type Plan = Tier | Legacy;
/** แพ็กที่ขายอยู่ เรียงถูก → แพง */
export const TIERS: Tier[] = ['p99', 'p175', 'p299', 'p399', 'p599'];
export const LEGACY: Legacy[] = ['starter', 'pro', 'max'];
export const PLANS: Plan[] = [...TIERS, ...LEGACY];

export const PLAN_PRICE: Record<Plan, number> = { p99: 99, p175: 175, p299: 299, p399: 399, p599: 599, starter: 310, pro: 310, max: 310 };
const NAME: Record<Plan, string> = { p99: 'เริ่มขาย', p175: 'จริงจัง', p299: 'ขายดี', p399: 'มือโปร', p599: 'ร้านใหญ่', starter: 'ทุกฟังก์ชัน', pro: 'ทุกฟังก์ชัน', max: 'ทุกฟังก์ชัน' };
export const PLAN_LABEL = Object.fromEntries(PLANS.map((p) => [p, `฿${PLAN_PRICE[p]} · ${NAME[p]}`])) as Record<Plan, string>;
/** แพ็กที่แนะนำ (ติดป้าย "ขายดี") */
export const POPULAR: Tier = 'p299';

/** ตรวจสลิปฟรีต่อเดือน (0 = ไม่มีฟรี จ่ายทุกครั้ง) */
export const SLIP_QUOTA = Object.fromEntries(PLANS.map((p) => [p, 0])) as Record<Plan, number>;
/** ค่าตรวจสลิปต่อครั้ง (บาท) */
export const SLIP_PRICE = 0.3;

export type Feature = 'report' | 'agents' | 'appearance' | 'mail' | 'renewals' | 'line_shop' | 'otp' | 'accounting' | 'staff' | 'export' | 'premium_themes' | 'loyalty' | 'supplier' | 'offline' | 'requests' | 'leaderboard';
const F175: Feature[] = ['report', 'appearance', 'export', 'loyalty', 'otp', 'mail', 'renewals', 'premium_themes', 'offline', 'requests', 'leaderboard'];
const F299: Feature[] = [...F175, 'staff'];
const F399: Feature[] = [...F299, 'line_shop', 'accounting', 'agents'];
const ALL: Feature[] = [...F399, 'supplier'];
const FEATURES: Record<Plan, Feature[]> = { p99: [], p175: F175, p299: F299, p399: F399, p599: ALL, starter: ALL, pro: ALL, max: ALL };
export const FEATURE_LABEL: Record<Feature, string> = {
  report: 'ปุ่มแจ้งปัญหา', agents: 'ระบบตัวแทนราคาส่ง', appearance: 'ฟอนต์ · เอฟเฟกต์ · เพลง', mail: 'อีเมลแจ้งลูกค้า', renewals: 'ต่อเมลอัตโนมัติผ่าน LINE', line_shop: 'ขายสินค้าใน LINE',
  otp: 'ค้นหา OTP', accounting: 'บัญชี รายรับ ต้นทุน กำไร', staff: 'แอดมินพนักงาน', export: 'ส่งออก Excel', premium_themes: 'ธีมพิเศษทุกแบบ',
  loyalty: 'ชวนเพื่อน · แต้มสะสม', supplier: 'API ร้านส่ง (ซัพพลายเออร์)',
  offline: 'ขายนอกเว็บ (ลูกค้า · ออเดอร์ออฟไลน์)', requests: 'ฟอร์มขอสินค้า (คำขอพิเศษ)', leaderboard: 'อันดับคนเติมเงิน',
};

/** จำนวนสูงสุดต่อแพ็ก (null = ไม่จำกัด · 0 = ยังไม่มีในแพ็กนี้) */
/** offline_orders / requests นับต่อเดือน (เวลาไทย) · ที่เหลือนับที่มีอยู่ */
export type Limit = 'products' | 'coupons' | 'otp_mailboxes' | 'mail_senders' | 'renewals' | 'staff' | 'offline_orders' | 'requests';
/** กล่องเมล OTP ที่ระบบค้นได้ต่อครั้ง (แพ็ก "ไม่จำกัด" ก็หยุดที่จำนวนนี้ กันค้นช้า / เซิร์ฟเวอร์หนัก) */
export const OTP_MAILBOX_CAP = 100;
const TOP: Record<Limit, number | null> = { products: null, coupons: null, otp_mailboxes: OTP_MAILBOX_CAP, mail_senders: null, renewals: null, staff: null, offline_orders: null, requests: null };
const LIMITS: Record<Plan, Record<Limit, number | null>> = {
  p99: { products: 10, coupons: 3, otp_mailboxes: 0, mail_senders: 0, renewals: 0, staff: 0, offline_orders: 0, requests: 0 },
  p175: { products: null, coupons: null, otp_mailboxes: 20, mail_senders: 10, renewals: 10, staff: 0, offline_orders: 50, requests: 50 },
  p299: { products: null, coupons: null, otp_mailboxes: 50, mail_senders: 50, renewals: 50, staff: 2, offline_orders: 300, requests: 200 },
  p399: { products: null, coupons: null, otp_mailboxes: 75, mail_senders: 75, renewals: 75, staff: 5, offline_orders: 1000, requests: 500 },
  p599: TOP, starter: TOP, pro: TOP, max: TOP,
};
export const LIMIT_LABEL: Record<Limit, string> = { products: 'สินค้า', coupons: 'คูปอง', otp_mailboxes: 'กล่องเมลค้นหา OTP', mail_senders: 'Gmail ผู้ส่งอีเมล', renewals: 'ลูกค้าต่อเมล', staff: 'แอดมินพนักงาน', offline_orders: 'ออเดอร์นอกเว็บ', requests: 'คำขอพิเศษ' };
export const LIMIT_UNIT: Record<Limit, string> = { products: 'รายการ', coupons: 'โค้ด', otp_mailboxes: 'กล่อง', mail_senders: 'บัญชี', renewals: 'บัญชี', staff: 'คน', offline_orders: 'รายการ/เดือน', requests: 'คำขอ/เดือน' };
/** แพ็กที่โฆษณาว่าไม่จำกัด แต่ระบบมีเพดานเพื่อความเร็ว */
const ADVERTISED_UNLIMITED: Partial<Record<Limit, number>> = { otp_mailboxes: OTP_MAILBOX_CAP };

export const isPlan = (p: string | null | undefined): p is Plan => (PLANS as string[]).includes(p ?? '');
export const isTier = (p: string | null | undefined): p is Tier => (TIERS as string[]).includes(p ?? '');
export const isLegacy = (p: string | null | undefined): p is Legacy => (LEGACY as string[]).includes(p ?? '');
export const planOf = (p: string | null | undefined): Plan => (isPlan(p) ? p : 'max');
/** ร้านแพ็กเกจนี้ใช้ฟีเจอร์นี้ได้ไหม (ค่าแปลก / ไม่มี = ร้านเก่า ได้ครบ) */
export const can = (plan: string | null | undefined, feature: Feature) => FEATURES[planOf(plan)].includes(feature);
/** แพ็กถูกสุดที่ได้ฟีเจอร์นี้ */
export const minPlan = (feature: Feature): Tier => TIERS.find((p) => FEATURES[p].includes(feature)) ?? 'p599';
export const limitOf = (plan: string | null | undefined, key: Limit): number | null => LIMITS[planOf(plan)][key];
/** ตัวเลขที่โชว์ลูกค้า (เพดานระบบ = "ไม่จำกัด") */
export const limitText = (n: number | null, key: Limit) => (n === null || n === ADVERTISED_UNLIMITED[key] ? 'ไม่จำกัด' : n === 0 ? '–' : `${n.toLocaleString('th-TH')} ${LIMIT_UNIT[key]}`);
export const couponLimit = (plan: string | null | undefined) => limitOf(plan, 'coupons');

/** แพ็กถัดไปที่ได้มากกว่าเดิม (ราคาไม่ต่ำกว่าแพ็กปัจจุบัน) */
export function upgradeFor(plan: string | null | undefined, key: Limit): Tier | null {
  const cur = planOf(plan), lim = LIMITS[cur][key];
  if (lim === null) return null;
  return TIERS.find((t) => PLAN_PRICE[t] >= PLAN_PRICE[cur] && t !== cur && (LIMITS[t][key] === null || LIMITS[t][key]! > lim)) ?? null;
}

/** ข้อความเมื่อเพิ่มต่อไม่ได้ */
export function limitMsg(plan: string | null | undefined, key: Limit): string {
  const cur = planOf(plan), lim = LIMITS[cur][key], next = upgradeFor(cur, key);
  const head = lim === 0 ? `แพ็กเกจ ${PLAN_LABEL[cur]} ยังไม่มี${LIMIT_LABEL[key]}` : `แพ็กเกจ ${PLAN_LABEL[cur]} เพิ่ม${LIMIT_LABEL[key]} ได้สูงสุด ${lim} ${LIMIT_UNIT[key]}`;
  return next ? `${head} · อัปเกรดเป็น ${PLAN_LABEL[next]} เพื่อเพิ่มได้${limitText(LIMITS[next][key], key) === 'ไม่จำกัด' ? 'ไม่จำกัด' : ` ${limitText(LIMITS[next][key], key)}`}` : head;
}

/** ครบโควตาหรือยัง: null = ยังเพิ่มได้ · string = ข้อความแจ้ง (count = จำนวนที่มีอยู่ตอนนี้) */
export function overLimit(plan: string | null | undefined, key: Limit, count: number, adding = 1): string | null {
  const lim = limitOf(plan, key);
  return lim !== null && count + adding > lim ? limitMsg(plan, key) : null;
}

/** ข้อความเมื่อแพ็กยังไม่มีฟีเจอร์ */
export const featureMsg = (feature: Feature) => { const p = minPlan(feature); return `${FEATURE_LABEL[feature]} อยู่ในแพ็กเกจ ${PLAN_LABEL[p]}${p === TIERS[TIERS.length - 1] ? '' : ' ขึ้นไป'}`; };

/** ตารางเทียบแพ็ก (หน้าแพ็กเกจในหลังบ้าน) */
export const COMPARE: { label: string; key?: Limit; feature?: Feature; core?: true }[] = [
  { label: 'หน้าร้าน · ส่งของอัตโนมัติ · ตรวจสลิป · กระเป๋าเงิน', core: true },
  { label: 'ลูกค้าสลับโหมดมืด / สว่าง', core: true },
  { label: 'สินค้า', key: 'products' },
  { label: 'คูปอง', key: 'coupons' },
  { label: 'ปุ่มแจ้งปัญหา', feature: 'report' },
  { label: 'ชวนเพื่อน · แต้มสะสม', feature: 'loyalty' },
  { label: 'ฟอนต์ · เอฟเฟกต์ · เพลง', feature: 'appearance' },
  { label: 'ส่งออก Excel', feature: 'export' },
  { label: 'ธีมพิเศษทุกแบบ', feature: 'premium_themes' },
  { label: 'อันดับคนเติมเงิน (กล่องหน้าร้าน)', feature: 'leaderboard' },
  { label: 'ขายนอกเว็บ (ออเดอร์ออฟไลน์)', key: 'offline_orders' },
  { label: 'ฟอร์มขอสินค้า (คำขอพิเศษ)', key: 'requests' },
  { label: 'กล่องเมลค้นหา OTP', key: 'otp_mailboxes' },
  { label: 'Gmail ผู้ส่งอีเมลแจ้งลูกค้า', key: 'mail_senders' },
  { label: 'ลูกค้าต่อเมลอัตโนมัติผ่าน LINE', key: 'renewals' },
  { label: 'ขายสินค้าใน LINE', feature: 'line_shop' },
  { label: 'บัญชี รายรับ ต้นทุน กำไร', feature: 'accounting' },
  { label: 'แอดมินพนักงาน', key: 'staff' },
  { label: 'ระบบตัวแทนราคาส่ง', feature: 'agents' },
  { label: 'API ร้านส่ง (ซัพพลายเออร์)', feature: 'supplier' },
];
/** ค่าในช่องตาราง: true/false หรือข้อความ */
export function compareCell(plan: Plan, row: (typeof COMPARE)[number]): boolean | string {
  if (row.core) return true;
  if (row.feature) return can(plan, row.feature);
  const n = limitOf(plan, row.key!);
  return n === 0 ? false : limitText(n, row.key!);
}
