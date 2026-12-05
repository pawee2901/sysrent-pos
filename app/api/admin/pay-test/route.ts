import { NextResponse } from 'next/server';
import { z } from 'zod';
import { body, fail, requireAdmin } from '@/lib/api';
import { promptPayQrSvg } from '@/lib/promptpay';
import { isBankTarget, payTargetError } from '@/lib/thaiqr';

const schema = z.object({ target: z.string().trim().min(1).max(512), amount: z.number().min(1).max(100000) });

/**
 * ทดลอง QR รับเงิน (ยังไม่บันทึก): สร้าง QR แบบเดียวกับที่ลูกค้าจะเห็นตอนจ่าย จากเลข / QR ที่กรอกอยู่
 * ให้แอดมินสแกนด้วยแอปธนาคาร ดูว่าชื่อบัญชีกับยอดถูกไหม ก่อนเปิดให้ลูกค้าใช้ · ไม่สร้างรายการในระบบ
 */
export async function POST(req: Request) {
  const a = await requireAdmin('settings');
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const { target, amount } = b.data;
  const e = payTargetError(target);
  if (e) return fail(e, 400);
  if (isBankTarget(target)) return fail('บัญชีธนาคารไม่มี QR · ลูกค้าจะเห็นเลขบัญชีให้โอนแทน', 400);
  try {
    return NextResponse.json({ ok: true, svg: await promptPayQrSvg(target, Math.round(amount * 100) / 100) });
  } catch { return fail('สร้าง QR ไม่ได้ ตรวจเลข / รูป QR อีกครั้ง', 400); }
}
