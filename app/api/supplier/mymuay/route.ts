import { NextResponse } from 'next/server';
import { getShop } from '@/lib/shop';
import { mmSync } from '@/lib/mymuay';

export const dynamic = 'force-dynamic';

/**
 * Webhook จาก mymuay (ตั้งที่หลังบ้าน mymuay → API key → Webhook: https://<ร้าน>.sysrent.shop/api/supplier/mymuay)
 * ไม่เชื่อข้อมูลใน body: ใช้แค่ ref เพื่อรู้ว่าต้องถามผลรายการไหน แล้วถาม mymuay เองด้วยคีย์ของร้าน
 */
export async function POST(req: Request) {
  const shop = await getShop();
  if (!shop) return NextResponse.json({ ok: false }, { status: 404 });
  const b = (await req.json().catch(() => null)) as { order?: { ref?: unknown } } | null;
  const ref = typeof b?.order?.ref === 'string' && /^[A-Za-z0-9._:-]{1,64}$/.test(b.order.ref) ? b.order.ref : null;
  if (!ref) return NextResponse.json({ ok: true, ignored: true });
  const r = await mmSync({ shopId: shop.id, ref });
  return NextResponse.json({ ok: true, ...r });
}
