import 'server-only';
import { after } from 'next/server';
import { db } from '@/lib/db';
import { getShop } from '@/lib/shop';
import { adminKind, clientIp, getCustomer } from '@/lib/auth';

/**
 * ประวัติการทำงานของแอดมิน: ห่อ API หลังบ้าน → ทำสำเร็จ (HTTP 2xx) แล้วจดว่าใครทำอะไร
 * ไม่จดรหัสผ่าน / คีย์ / ข้อมูลบัญชีที่ส่งให้ลูกค้า · ยังไม่รัน 0065 = ไม่จด (API ทำงานปกติ)
 */
const HIDE = /pass|secret|token|key|turnstile|content|delivered|body_tpl|headers|image|blocks|html|css|logo|banner|avatar|slip/i;

const ACTION_TH: Record<string, string> = {
  create: 'เพิ่ม', update: 'แก้ไข', save: 'บันทึก', delete: 'ลบ', remove: 'ลบ', toggle: 'เปิด / ปิด', status: 'เปลี่ยนสถานะ', active: 'เปิด / ปิด',
  deliver: 'ส่งของ', refund: 'คืนเงิน', cancel: 'ยกเลิก', block: 'ระงับ / ปลดระงับ', password: 'ตั้งรหัสผ่าน', balance: 'ปรับยอดเงิน', adjust: 'ปรับยอด',
  role: 'ตั้งยศ', perms: 'ตั้งสิทธิ์', entry: 'จดรายการบัญชี', delete_entry: 'ลบรายการบัญชี', account: 'บันทึกบัญชีเงิน', delete_account: 'ลบบัญชีเงิน',
  theme: 'เปลี่ยนธีม', layout: 'จัดหน้าร้าน', edit: 'แก้ไข', notify: 'ส่งแจ้งเตือนซ้ำ', confirm_pay: 'ยืนยันการจ่าย', reject_pay: 'ปฏิเสธการจ่าย',
  download: 'ดาวน์โหลด', stock_add: 'เติมสต็อก', stock_delete: 'ลบสต็อก', import: 'นำเข้าข้อมูล', map: 'ผูกสินค้า', retry: 'ส่งใหม่', test: 'ทดลอง',
};

function describe(method: string, b: Record<string, unknown> | null): { action: string; detail: string } {
  const act = typeof b?.action === 'string' ? b.action : method === 'GET' ? 'download' : method === 'DELETE' ? 'delete' : method === 'PATCH' || method === 'PUT' ? 'update' : 'save';
  const parts: string[] = [];
  const walk = (o: Record<string, unknown>, depth: number) => {
    for (const [k, v] of Object.entries(o)) {
      if (k === 'action' || HIDE.test(k) || parts.length >= 8) continue;
      if (v === null || v === undefined || v === '') continue;
      if (typeof v === 'string') parts.push(`${k}: ${v.length > 40 ? v.slice(0, 40) + '…' : v}`);
      else if (typeof v === 'number' || typeof v === 'boolean') parts.push(`${k}: ${v}`);
      else if (Array.isArray(v)) parts.push(`${k}: ${v.length} รายการ`);
      else if (typeof v === 'object' && depth < 1) walk(v as Record<string, unknown>, depth + 1);
    }
  };
  if (b) walk(b, 0);
  return { action: ACTION_TH[act] ?? act, detail: parts.join(' · ').slice(0, 400) };
}

export function audited<A extends unknown[]>(area: string, fn: (req: Request, ...rest: A) => Promise<Response>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    let b: Record<string, unknown> | null = null;
    if ((req.headers.get('content-type') ?? '').includes('application/json')) {
      try { const j = await req.clone().json(); if (j && typeof j === 'object' && !Array.isArray(j)) b = j as Record<string, unknown>; } catch { /* ไม่ใช่ JSON */ }
    }
    if (!b && req.method === 'GET') b = Object.fromEntries(new URL(req.url).searchParams);
    const res = await fn(req, ...rest);
    if (res.status >= 200 && res.status < 300) {
      const kind = await adminKind();
      if (kind) {
        const [shop, me, ip] = await Promise.all([getShop(), kind === 'staff' ? getCustomer() : null, clientIp()]);
        const { action, detail } = describe(req.method, b);
        if (shop) after(async () => {
          const { error } = await db().from('shop_audit').insert({ shop_id: shop.id, actor: kind === 'owner' ? 'เจ้าของร้าน' : `@${me?.username ?? 'แอดมิน'}`, area, action, detail, ip: ip.slice(0, 60) });
          if (error && error.code !== '42P01' && error.code !== 'PGRST205') console.error('[audit]', error.message);
        });
      }
    }
    return res;
  };
}
