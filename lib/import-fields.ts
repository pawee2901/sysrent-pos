/**
 * ย้ายข้อมูลจากเว็บเดิม: ช่องข้อมูลของแต่ละประเภท + ชื่อหัวคอลัมน์ที่ระบบจับคู่ให้เอง
 * ใช้ทั้งหน้าหลังบ้าน (จับคู่คอลัมน์ · ไฟล์ตัวอย่าง) และ API (ตรวจข้อมูล)
 */

export type ImportKind = 'products' | 'customers' | 'renewals' | 'orders';
export type Field = { key: string; label: string; req?: boolean; alias: string[]; eg: string };

export const KINDS: { k: ImportKind; l: string; d: string; perm: 'products' | 'customers' | 'renewals' | 'orders' }[] = [
  { k: 'products', l: 'สินค้า', d: 'หนึ่งแถว = หนึ่งแพ็กเกจ · ชื่อสินค้าซ้ำกันจะรวมเป็นสินค้าเดียว', perm: 'products' },
  { k: 'customers', l: 'ลูกค้า', d: 'ชื่อผู้ใช้ · ติดต่อ · ยอดเงินคงเหลือในกระเป๋า', perm: 'customers' },
  { k: 'renewals', l: 'ต่อเมล', d: 'เมลลูกค้า · แพ็กเกจ · วันหมดอายุ', perm: 'renewals' },
  { k: 'orders', l: 'ประวัติออเดอร์', d: 'ออเดอร์เก่าไว้ดูย้อนหลังและนับยอดขาย · เลขออเดอร์ซ้ำกัน = หลายรายการในออเดอร์เดียว', perm: 'orders' },
];

export const FIELDS: Record<ImportKind, Field[]> = {
  products: [
    { key: 'name', label: 'ชื่อสินค้า', req: true, alias: ['ชื่อสินค้า', 'สินค้า', 'ชื่อ', 'product', 'productname', 'name', 'title', 'แอป', 'app'], eg: 'Netflix' },
    { key: 'option', label: 'แพ็กเกจ / ตัวเลือก', alias: ['แพ็กเกจ', 'แพคเกจ', 'แพ็คเกจ', 'ตัวเลือก', 'ตัวเลือกสินค้า', 'option', 'package', 'variant', 'plan', 'ระยะเวลา'], eg: 'จอส่วนตัว 30 วัน' },
    { key: 'price', label: 'ราคาขาย', req: true, alias: ['ราคา', 'ราคาขาย', 'price', 'saleprice', 'ราคา(บาท)'], eg: '99' },
    { key: 'compare_at', label: 'ราคาเต็ม (ขีดฆ่า)', alias: ['ราคาเต็ม', 'ราคาปกติ', 'ราคาก่อนลด', 'compareat', 'compare', 'regularprice', 'fullprice'], eg: '159' },
    { key: 'cost', label: 'ต้นทุน', alias: ['ต้นทุน', 'ทุน', 'cost', 'ราคาทุน', 'ราคาส่ง'], eg: '60' },
    { key: 'days', label: 'จำนวนวัน', alias: ['จำนวนวัน', 'วัน', 'days', 'duration', 'อายุ', 'อายุการใช้งาน'], eg: '30' },
    { key: 'category', label: 'หมวดหมู่', alias: ['หมวด', 'หมวดหมู่', 'ประเภท', 'category', 'type', 'group'], eg: 'ดูหนัง' },
    { key: 'image', label: 'ลิงก์รูป', alias: ['รูป', 'รูปภาพ', 'ภาพ', 'image', 'img', 'picture', 'photo', 'imageurl', 'thumbnail'], eg: 'https://…/netflix.png' },
    { key: 'description', label: 'รายละเอียด', alias: ['รายละเอียด', 'คำอธิบาย', 'description', 'desc', 'detail', 'details'], eg: 'ดูได้ 1 จอ ภาพ 4K' },
  ],
  customers: [
    { key: 'username', label: 'ชื่อผู้ใช้', alias: ['ชื่อผู้ใช้', 'ยูสเซอร์', 'ยูส', 'username', 'user', 'login', 'ไอดี', 'id'], eg: 'somchai01' },
    { key: 'email', label: 'อีเมล', alias: ['อีเมล', 'อีเมล์', 'เมล', 'email', 'e-mail', 'mail'], eg: 'somchai@gmail.com' },
    { key: 'contact', label: 'ติดต่อ (LINE / เบอร์)', alias: ['ติดต่อ', 'เบอร์', 'เบอร์โทร', 'โทร', 'โทรศัพท์', 'phone', 'tel', 'mobile', 'line', 'ไลน์', 'ไอดีไลน์', 'contact'], eg: '0812345678' },
    { key: 'name', label: 'ชื่อที่แสดง / ชื่อลูกค้า', alias: ['ชื่อที่แสดง', 'ชื่อลูกค้า', 'ชื่อเล่น', 'ชื่อ-นามสกุล', 'ชื่อจริง', 'ชื่อ', 'displayname', 'fullname', 'nickname', 'name'], eg: 'สมชาย ใจดี' },
    { key: 'old_id', label: 'รหัสลูกค้า (เว็บเดิม)', alias: ['รหัสลูกค้า', 'ไอดีลูกค้า', 'customerid', 'customer_id', 'memberid', 'userid', 'uid'], eg: '' },
    { key: 'balance', label: 'ยอดเงินคงเหลือ', alias: ['ยอดเงิน', 'เงินคงเหลือ', 'ยอดคงเหลือ', 'คงเหลือ', 'ยอดกระเป๋า', 'กระเป๋าเงิน', 'เครดิต', 'balance', 'credit', 'wallet', 'point', 'points', 'money'], eg: '150' },
    { key: 'password', label: 'รหัสผ่าน (ถ้ามี)', alias: ['รหัสผ่าน', 'password', 'pwd'], eg: '' },
  ],
  renewals: [
    { key: 'email', label: 'เมลลูกค้า', req: true, alias: ['เมลลูกค้า', 'อีเมลลูกค้า', 'อีเมล', 'อีเมล์', 'เมล', 'email', 'customeremail', 'mail'], eg: 'somchai@gmail.com' },
    { key: 'expires', label: 'วันหมดอายุ', req: true, alias: ['วันหมดอายุ', 'หมดอายุ', 'วันหมด', 'หมด', 'expire', 'expires', 'expiry', 'expiredate', 'enddate', 'end'], eg: '2026-12-31' },
    { key: 'package', label: 'แพ็กเกจ', alias: ['แพ็กเกจ', 'แพคเกจ', 'แพ็คเกจ', 'package', 'plan', 'สินค้า', 'product', 'option'], eg: 'YouTube Premium · 1 เดือน' },
    { key: 'fam', label: 'เมลร้าน / Family', alias: ['เมลร้าน', 'เมลหลัก', 'family', 'fam', 'famemail', 'กลุ่ม', 'บัญชีหลัก'], eg: 'shopfam1@gmail.com' },
    { key: 'note', label: 'หมายเหตุ', alias: ['หมายเหตุ', 'โน้ต', 'note', 'notes', 'remark'], eg: '' },
  ],
  orders: [
    { key: 'code', label: 'เลขออเดอร์', alias: ['เลขออเดอร์', 'เลขที่ออเดอร์', 'ออเดอร์', 'เลขที่', 'order', 'orderid', 'orderno', 'ordercode', 'code', 'id'], eg: 'A1001' },
    { key: 'date', label: 'วันที่สั่ง', req: true, alias: ['วันที่', 'วันที่สั่ง', 'วันที่สั่งซื้อ', 'สั่งเมื่อ', 'จ่ายเมื่อ', 'ชำระเมื่อ', 'วันที่จ่าย', 'วันที่ชำระ', 'สร้างเมื่อ', 'เวลา', 'date', 'created', 'createdat', 'orderdate', 'paidat', 'time', 'datetime'], eg: '2026-10-05 14:30' },
    { key: 'date2', label: 'วันที่สำรอง (ใช้เมื่อวันที่สั่งว่าง)', alias: ['ส่งเมื่อ', 'วันที่ส่ง', 'อัปเดตเมื่อ', 'updated', 'updatedat', 'deliveredat'], eg: '' },
    { key: 'product', label: 'สินค้า', req: true, alias: ['สินค้า', 'ชื่อสินค้า', 'รายการ', 'product', 'item', 'productname', 'name'], eg: 'Netflix' },
    { key: 'option', label: 'แพ็กเกจ / ตัวเลือก', alias: ['แพ็กเกจ', 'แพคเกจ', 'แพ็คเกจ', 'ตัวเลือก', 'option', 'package', 'variant'], eg: 'จอส่วนตัว 30 วัน' },
    { key: 'total', label: 'ยอดเงิน', req: true, alias: ['ยอด', 'ยอดเงิน', 'ยอดรวม', 'ราคา', 'รวม', 'total', 'amount', 'price', 'paid'], eg: '99' },
    { key: 'qty', label: 'จำนวน', alias: ['จำนวน', 'qty', 'quantity', 'ชิ้น'], eg: '1' },
    { key: 'customer', label: 'ลูกค้า (ชื่อผู้ใช้ / เมล / เบอร์)', alias: ['ลูกค้า', 'ชื่อผู้ใช้', 'ผู้ซื้อ', 'รหัสลูกค้า', 'customer', 'username', 'user', 'buyer'], eg: 'somchai01' },
    { key: 'status', label: 'สถานะ', alias: ['สถานะ', 'status', 'state'], eg: 'สำเร็จ' },
    { key: 'paid_by', label: 'ชำระด้วย', alias: ['ชำระด้วย', 'ช่องทาง', 'ช่องทางชำระ', 'วิธีชำระ', 'payment', 'paymentmethod', 'paidby', 'method'], eg: 'พร้อมเพย์' },
    { key: 'info', label: 'ข้อมูลที่ลูกค้ากรอก', alias: ['ข้อมูลลูกค้า', 'ข้อมูลที่กรอก', 'เป้าหมาย', 'ไอดีเกม', 'uid', 'หมายเหตุ', 'info', 'target', 'note', 'remark'], eg: '' },
    { key: 'delivered', label: 'ของที่ส่งให้ลูกค้า', alias: ['ของที่ส่ง', 'บัญชีที่ส่ง', 'สิ่งที่ได้รับ', 'delivered', 'account', 'result', 'รายละเอียดบัญชี'], eg: 'user: a@b.com / pass: 1234' },
  ],
};

const norm = (s: string) => s.toLowerCase().replace(/[\s_\-.:()/]+/g, '');

/** จับคู่ช่อง ↔ หัวคอลัมน์ให้เอง (ตรงกันทั้งคำก่อน แล้วค่อยดูคำที่ขึ้นต้นเหมือนกัน) · -1 = ไม่ใช้ */
export function autoMap(kind: ImportKind, head: string[]): Record<string, number> {
  const h = head.map(norm), used = new Set<number>(), out: Record<string, number> = {};
  for (const pass of [0, 1] as const) {
    for (const f of FIELDS[kind]) {
      if (out[f.key] !== undefined && out[f.key] >= 0) continue;
      const al = f.alias.map(norm);
      const i = h.findIndex((x, j) => !used.has(j) && (pass === 0 ? al.includes(x) || x === norm(f.label) : f.key !== 'password' && al.some((a) => a.length >= 3 && x.startsWith(a))));
      out[f.key] = i;
      if (i >= 0) used.add(i);
    }
  }
  return out;
}

const SHEET_NAMES: Record<ImportKind, string[]> = {
  products: ['สินค้า', 'product', 'products', 'item', 'items', 'catalog', 'แพ็กเกจ', 'package'],
  customers: ['ลูกค้า', 'สมาชิก', 'customer', 'customers', 'member', 'members', 'user', 'users'],
  renewals: ['ต่อเมล', 'ต่ออายุ', 'renew', 'renewal', 'renewals', 'subscription', 'subscriptions', 'family'],
  orders: ['ออเดอร์', 'คำสั่งซื้อ', 'ประวัติ', 'ยอดขาย', 'order', 'orders', 'sales', 'history', 'transaction', 'transactions'],
};

/** ชีตที่น่าจะเป็นข้อมูลประเภทนี้: ชื่อชีตตรง > คอลัมน์ที่จำเป็นครบ > จับคู่คอลัมน์ได้มาก */
export function bestSheet(kind: ImportKind, sheets: { name: string; t: { head: string[] } }[]): number {
  let best = 0, top = -1;
  sheets.forEach((sh, i) => {
    const n = norm(sh.name);
    const m = autoMap(kind, sh.t.head);
    const req = FIELDS[kind].filter((f) => f.req);
    const score = (SHEET_NAMES[kind].some((a) => n.includes(norm(a))) ? 100 : 0)
      + (req.every((f) => m[f.key] >= 0) ? 20 : 0) + Object.values(m).filter((v) => v >= 0).length;
    if (score > top) { top = score; best = i; }
  });
  return best;
}
