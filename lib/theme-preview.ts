import 'server-only';
import { cookies } from 'next/headers';
import { isShopAdmin } from '@/lib/auth';
import { themeOf } from '@/lib/themes';

/** ดูตัวอย่างธีม (ยังไม่บันทึก): คุกกี้อายุสั้น เห็นเฉพาะคนที่เข้าหลังบ้านร้านนี้อยู่ */
export const PREVIEW_COOKIE = 'tprev';

export async function previewTheme(): Promise<string | null> {
  const v = (await cookies()).get(PREVIEW_COOKIE)?.value;
  if (!v || !themeOf(v)) return null;
  return (await isShopAdmin()) ? v : null;
}
