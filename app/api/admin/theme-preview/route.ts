import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api';
import { themeOf } from '@/lib/themes';
import { PREVIEW_COOKIE } from '@/lib/theme-preview';
import { to } from '@/lib/routes';

/** หลังบ้าน → ธีม → "ดูตัวอย่าง": เปิดหน้าร้านในธีมนั้น (ไม่บันทึก) · ?off=1 = เลิกดูตัวอย่าง */
export async function GET(req: Request) {
  const a = await requireAdmin('settings');
  if ('res' in a) return a.res;
  const u = new URL(req.url);
  const t = u.searchParams.get('t') ?? '';
  const host = req.headers.get('host') ?? u.host;
  const base = `${req.headers.get('x-forwarded-proto') ?? u.protocol.replace(':', '')}://${host}`;
  if (u.searchParams.get('off') || !themeOf(t)) {
    const res = NextResponse.redirect(`${base}${to('/admin/settings')}`);
    res.cookies.delete(PREVIEW_COOKIE);
    return res;
  }
  const res = NextResponse.redirect(`${base}/`);
  res.cookies.set(PREVIEW_COOKIE, t, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 30 * 60, secure: process.env.NODE_ENV === 'production' && base.startsWith('https') });
  return res;
}
