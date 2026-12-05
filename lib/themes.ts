/**
 * ธีมหน้าร้าน (ใช้ทั้งฝั่งเซิร์ฟเวอร์และหน้าตั้งค่า) — หน้าตาของแต่ละธีมอยู่ที่ app/themes.css (.store[data-style="..."])
 * premium = ต้องซื้อที่ sysrent.shop ก่อน · ตอนนี้ทุกธีมฟรี (premium: false) · action 'themes' ของเว็บหลักยังรับ key ได้ตามเดิม
 */
import { can } from '@/lib/plan';

export type Theme = { key: string; name: string; desc: string; premium: boolean; accent: string };

export const THEMES: Theme[] = [
  { key: 'modern', name: 'โมเดิร์น', desc: 'หัวเว็บพื้นเข้มไล่สี ปุ่มแคปซูล ดูทันสมัย', premium: false, accent: 'indigo' },
  { key: 'minimal', name: 'มินิมอล', desc: 'ขาวสะอาด ปุ่มดำ เรียบหรู อ่านง่าย', premium: false, accent: 'sky' },
  { key: 'cute', name: 'น่ารักพาสเทล', desc: 'โทนพาสเทล ฟอนต์กลม ปุ่มมนนูน ลายหัวใจ', premium: false, accent: 'pink' },
  { key: 'glass', name: 'ออโรร่ากระจก', desc: 'พื้นไล่สีเคลื่อนไหว กล่องกระจกฝ้าใส ดูล้ำ', premium: false, accent: 'violet' },
  { key: 'pop', name: 'ป๊อปคอมิก', desc: 'ขอบดำหนา เงาแข็ง สีสดแบบการ์ตูน กดแล้วปุ่มยุบ', premium: false, accent: 'orange' },
  { key: 'neon', name: 'นีออนราตรี', desc: 'พื้นมืด ขอบและตัวหนังสือเรืองแสงสีร้าน สไตล์เกมมิ่ง', premium: false, accent: 'violet' },
  { key: 'luxe', name: 'หรูหรา', desc: 'พื้นงาช้าง หัวข้อตัวอักษรมีเชิง มุมคม กรอบเส้นบาง', premium: false, accent: 'brown' },
  { key: 'candy', name: 'ลูกกวาดสายรุ้ง', desc: 'พาสเทลหลายสี ขอบสายรุ้ง ปุ่มเยลลี่ การ์ดสินค้าสลับสี', premium: false, accent: 'pink' },
  { key: 'kitty', name: 'เหมียวเหมียว', desc: 'โทนครีมอุ่น ลายรอยเท้าแมว การ์ดสินค้ามีหูแมว', premium: false, accent: 'orange' },
  { key: 'cloud', name: 'ปุยเมฆฟ้าใส', desc: 'ท้องฟ้าไล่สี ก้อนเมฆ การ์ดฟูนุ่มลอยได้ ปุ่มเงาวาว', premium: false, accent: 'sky' },
  { key: 'carbon', name: 'คาร์บอนสปอร์ต', desc: 'ลายคาร์บอน แถบแข่งสีร้าน ปุ่มเฉียง หัวข้อตัวหนาเอียง สายรถ', premium: false, accent: 'red' },
  { key: 'tactical', name: 'แทคติคอล', desc: 'เขียวทหาร ลายพราง มุมกรอบเล็ง ตัวหนังสือแบบป้ายสั่งการ', premium: false, accent: 'lime' },
  { key: 'steel', name: 'เหล็กอุตสาหกรรม', desc: 'แผ่นเหล็กขัด หมุดย้ำมุมการ์ด แถบเตือนเหลืองดำ', premium: false, accent: 'blue' },
  { key: 'cyber', name: 'ไซเบอร์ HUD', desc: 'กรมท่าเข้ม กล่องมุมตัดเฉียง เส้นเรืองแสงบาง แบบหน้าจอเกม', premium: false, accent: 'sky' },
  { key: 'noir', name: 'หรู ดำ-ทอง', desc: 'พื้นดำแสงทอง หัวข้อตัวมีเชิง กรอบทองบาง ปุ่มทองไล่เฉด แบบร้านแบรนด์เนม', premium: false, accent: 'amber' },
  { key: 'clay', name: 'พาสเทล 3D', desc: 'พาสเทลม่วงชมพู การ์ดหนานุ่มแบบดินน้ำมัน ปุ่มเยลลี่ ชี้แล้วเด้งเอียง', premium: false, accent: 'pink' },
  { key: 'arcade', name: 'เกมมิ่งนีออน', desc: 'พื้นมืดลายตาราง นีออนฟ้าชมพู มุมตัดเฉียง สินค้าเป็นไอเทมมีระดับ LEGENDARY', premium: false, accent: 'violet' },
  { key: 'stream', name: 'แอปสตรีมมิ่ง', desc: 'พื้นมืด หน้าแรกแบนเนอร์ใหญ่ สินค้าเป็นโปสเตอร์เลื่อนข้าง แบบแอปดูหนัง', premium: false, accent: 'orange' },
  { key: 'sticker', name: 'สมุดสติกเกอร์', desc: 'กระดาษตาราง ฟอนต์ลายมือ การ์ดเอียงติดเทปกาว ไฮไลต์หัวข้อ', premium: false, accent: 'rose' },
];

export const themeOf = (key: string) => THEMES.find((t) => t.key === key);

/** ร้านใช้ธีมนี้ได้ไหม (ธีมฟรี หรือซื้อแล้ว) */
export const canUseTheme = (key: string, owned: string[]) => {
  const t = themeOf(key);
  return !!t && (!t.premium || owned.includes(key));
};

/** ธีมที่หน้าร้านใช้จริง — ธีมพิเศษที่หมดสิทธิ์ (ถูกถอน) กลับเป็นโมเดิร์น */
export const activeTheme = (key: string, owned: string[]) => (canUseTheme(key, owned) ? key : 'modern');

/** ธีมที่ร้านมีสิทธิ์: Max ได้ธีมพิเศษทุกแบบ · แพ็กเกจอื่นตามที่ซื้อ */
export const ownedThemes = (plan: string | null | undefined, owned: string[] | null | undefined) =>
  can(plan, 'premium_themes') ? THEMES.filter((t) => t.premium).map((t) => t.key) : owned ?? [];

/* ---------- รูปแบบการ์ดสินค้า (โครงต่างกันจริง ไม่ใช่แค่สี) → .store[data-pc] ใน app/themes.css ---------- */
export type CardLayout = 'classic' | 'shop' | 'row' | 'poster' | 'tile' | 'big';
export const CARD_LAYOUTS: { key: CardLayout; name: string; desc: string }[] = [
  { key: 'classic', name: 'มาตรฐาน', desc: 'รูปบน ชื่อ-ราคาล่าง' },
  { key: 'shop', name: 'มีปุ่มซื้อ', desc: 'แบบร้านออนไลน์ มีปุ่ม "ซื้อเลย" ใต้การ์ด' },
  { key: 'row', name: 'รายการแนวนอน', desc: 'รูปเล็กซ้าย ราคาขวา อ่านง่าย ดูได้ทีละหลายชิ้น' },
  { key: 'poster', name: 'โปสเตอร์', desc: 'รูปเต็มการ์ด ชื่อ-ราคาทับบนรูป แบบแอปดูหนัง' },
  { key: 'tile', name: 'ไอคอนกลาง', desc: 'รูปกลมกลางการ์ด ราคาเป็นปุ่มแคปซูล น่ารัก' },
  { key: 'big', name: 'การ์ดใหญ่ 2 ปุ่ม', desc: 'รูปใหญ่เต็มการ์ด ป้ายส่วนลด · หมวดบนรูป · เหลือกี่ชิ้น · ช่วงราคา · ปุ่ม "ซื้อทันที" + "เพิ่ม" ลงตะกร้า' },
];
/** การ์ดตั้งต้นของแต่ละธีม (ร้านเลือกทับเองได้ที่ "สี · หัว/ท้ายเว็บ") */
export const THEME_CARD: Record<string, CardLayout> = {
  modern: 'shop', minimal: 'row', cute: 'tile', glass: 'poster', pop: 'shop', neon: 'poster', luxe: 'row',
  candy: 'tile', kitty: 'tile', cloud: 'tile', carbon: 'shop', tactical: 'row', steel: 'row', cyber: 'shop',
  noir: 'poster', clay: 'tile', arcade: 'classic', stream: 'poster', sticker: 'tile',
};
export const cardLayoutOf = (theme: string, pick?: string | null): CardLayout =>
  CARD_LAYOUTS.some((c) => c.key === pick) ? (pick as CardLayout) : THEME_CARD[theme] ?? 'classic';
