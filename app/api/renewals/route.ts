import { NextResponse } from 'next/server';
import { z } from 'zod';
import { body, fail, requireCustomer } from '@/lib/api';
import { loginFailed, loginLocked, loginOk } from '@/lib/auth';
import { linkRenewal, renewByWallet } from '@/lib/renewal-web';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('link'), code: z.string().trim().max(10) }),
  z.object({ action: z.literal('renew'), id: z.string().uuid(), optionId: z.string().uuid() }),
]);

/** ต่อเมลในเว็บ: ผูกรายการด้วยรหัสจากร้าน · ต่อด้วยกระเป๋าเงิน (ลูกค้าที่ล็อกอิน) */
export async function POST(req: Request) {
  const a = await requireCustomer();
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  if (b.data.action === 'link') {
    // เดารหัสผิดหลายครั้ง = พัก 15 นาที (กันสุ่มรหัสของคนอื่น)
    const keys = [`${a.shop.id}:rlink:${a.me.id}`];
    if (await loginLocked(keys)) return fail('ใส่รหัสผิดหลายครั้ง กรุณารอ 15 นาที', 429);
    const r = await linkRenewal(a.shop.id, a.me.id, b.data.code);
    if (!r.ok) { await loginFailed(keys); return fail(r.error, 400); }
    await loginOk(keys);
    return NextResponse.json({ ok: true, email: r.email });
  }
  const r = await renewByWallet(a.shop, a.me, b.data.id, b.data.optionId);
  return r.ok ? NextResponse.json({ ok: true, until: r.until }) : NextResponse.json({ ok: false, error: r.error, need: r.need ?? null }, { status: 400 });
}
