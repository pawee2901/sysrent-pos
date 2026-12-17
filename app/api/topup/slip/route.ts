import { NextResponse } from 'next/server';
import { fail, requireCustomer } from '@/lib/api';
import { verifyOpenSlip } from '@/lib/topup-slip';

/** เติมเงินแบบไม่กรอกยอด (ร้านรับแบบเลขบัญชี): แนบสลิป → เติมตามยอดในสลิป */
export async function POST(req: Request) {
  const a = await requireCustomer();
  if ('res' in a) return a.res;
  const form = await req.formData().catch(() => null);
  const file = form?.get('slip');
  const r = await verifyOpenSlip(a.shop, { id: a.me.id, username: a.me.username }, file instanceof Blob ? file : null);
  return r.ok ? NextResponse.json({ ok: true, amount: r.amount, balance: r.balance }) : fail(r.error, r.status);
}
