import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireCustomer } from '@/lib/api';
import { shopLoyalty } from '@/lib/loyalty';

/** ลูกค้าแลกแต้มเป็นเงินในกระเป๋า */
export async function POST(req: Request) {
  const a = await requireCustomer();
  if ('res' in a) return a.res;
  const b = await body(req, z.object({ points: z.number().int().min(1).max(10_000_000) }));
  if ('res' in b) return b.res;
  const cfg = await shopLoyalty(a.shop.id);
  if (!cfg.ready || !cfg.points.on) return fail('ร้านยังไม่เปิดระบบแต้ม', 400);
  if (b.data.points < cfg.points.min) return fail(`แลกขั้นต่ำ ${cfg.points.min.toLocaleString('th-TH')} แต้ม`, 400);
  const { data, error } = await db().rpc('shop_points_redeem', { p_shop: a.shop.id, p_customer: a.me.id, p_points: b.data.points, p_worth: cfg.points.worth });
  if (error) return fail(/NOT_ENOUGH/.test(error.message) ? 'แต้มไม่พอ' : 'แลกแต้มไม่สำเร็จ กรุณาลองใหม่', 400);
  return NextResponse.json({ ok: true, balance: Number(data) });
}
