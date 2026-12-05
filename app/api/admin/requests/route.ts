import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { audited } from '@/lib/audit';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('update'), id: z.string().uuid(), status: z.enum(['new', 'doing', 'done', 'rejected']), reply: z.string().trim().max(500).default('') }),
  z.object({ action: z.literal('delete'), id: z.string().uuid() }),
]);

/** หลังบ้าน → คำขอพิเศษ: เปลี่ยนสถานะ · จดคำตอบ · ลบ (ดูได้แม้ลดแพ็กแล้ว) */
export const POST = audited('คำขอพิเศษ', async (req: Request) => {
  const a = await requireAdmin('orders');
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const x = b.data, d = db();
  const q = x.action === 'update'
    ? d.from('shop_requests').update({ status: x.status, reply: x.reply, updated_at: new Date().toISOString() })
    : d.from('shop_requests').delete();
  const { data, error } = await q.eq('id', x.id).eq('shop_id', a.shop.id).select('id');
  if (error) return fail('บันทึกไม่สำเร็จ', 500);
  return data?.length ? NextResponse.json({ ok: true }) : fail('ไม่พบคำขอ', 404);
});
