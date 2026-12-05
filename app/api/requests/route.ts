import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail } from '@/lib/api';
import { getShop } from '@/lib/shop';
import { clientIp, getCustomer } from '@/lib/auth';
import { thMonth } from '@/lib/admin-page';
import { can, limitOf } from '@/lib/plan';
import { notifyRequest } from '@/lib/notify';

const schema = z.object({
  item: z.string().trim().min(1, 'บอกชื่อสินค้า / แอปที่อยากได้').max(120),
  detail: z.string().trim().max(1000).default(''),
  name: z.string().trim().max(80).default(''),
  contact: z.string().trim().min(3, 'ใส่ช่องทางติดต่อกลับ (LINE / เบอร์ / อีเมล)').max(120),
  website: z.string().max(0).optional(), // ช่องดักบอท (ซ่อนไว้ คนจริงไม่กรอก)
});
const PER_HOUR = 5;

/** ฟอร์มขอสินค้า (กล่องในหน้าร้าน) → คำขอพิเศษในหลังบ้าน · จำนวนต่อเดือนตามแพ็กของร้าน */
export async function POST(req: Request) {
  const shop = await getShop();
  if (!shop || !can(shop.plan, 'requests')) return fail('ร้านนี้ยังไม่เปิดรับคำขอ', 403);
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  if (b.data.website) return NextResponse.json({ ok: true });
  const d = db(), me = await getCustomer();
  const ip = createHash('sha256').update(`req:${shop.id}:${await clientIp()}`).digest('hex').slice(0, 32);

  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const [{ count: mine, error }, { count: month }] = await Promise.all([
    d.from('shop_requests').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).eq('ip_hash', ip).gte('created_at', hourAgo),
    d.from('shop_requests').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).gte('created_at', `${thMonth()}-01T00:00:00+07:00`),
  ]);
  if (error) return fail('ร้านยังไม่พร้อมรับคำขอ', 503); // ยังไม่รัน 0068
  if ((mine ?? 0) >= PER_HOUR) return fail('ส่งคำขอบ่อยเกินไป กรุณาลองใหม่ภายหลัง', 429);
  // ครบจำนวนต่อเดือนของแพ็ก: ไม่บอกเรื่องแพ็กกับลูกค้า
  const lim = limitOf(shop.plan, 'requests');
  if (lim !== null && (month ?? 0) >= lim) return fail('ร้านรับคำขอเดือนนี้ครบแล้ว ติดต่อร้านทางช่องทางอื่นได้เลย', 429);

  const { website: _w, ...row } = b.data;
  const { error: e2 } = await d.from('shop_requests').insert({ ...row, shop_id: shop.id, customer_id: me?.id ?? null, ip_hash: ip });
  if (e2) return fail('ส่งคำขอไม่สำเร็จ กรุณาลองใหม่', 500);
  notifyRequest(shop, row.item, row.detail, row.contact, me ? `@${me.username}` : row.name);
  return NextResponse.json({ ok: true });
}
