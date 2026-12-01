import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getShop } from '@/lib/shop';
import { to } from '@/lib/routes';

export const dynamic = 'force-dynamic';

/** ให้ Google เก็บหน้าร้าน · ไม่เก็บหน้าส่วนตัวของลูกค้า (ตะกร้า · จ่ายเงิน · ประวัติ · บัญชี) · หลังบ้านใส่ noindex ไว้ที่หน้าเอง (ไม่บอกที่อยู่ในไฟล์นี้) */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const shop = await getShop();
  if (!shop) return { rules: { userAgent: '*', disallow: '/' } };
  const h = await headers();
  const base = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const priv = ['/cart', '/checkout', '/orders', '/wallet', '/login', '/my', '/otp', '/otp-web', '/renew'].map((p) => to(p));
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', ...priv] }, sitemap: `${base}/sitemap.xml`, host: base };
}
