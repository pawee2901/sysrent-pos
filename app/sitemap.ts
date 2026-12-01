import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { getShop } from '@/lib/shop';
import { db } from '@/lib/db';
import { to } from '@/lib/routes';

export const dynamic = 'force-dynamic';

/** แผนผังเว็บให้ Google: หน้าแรก · หมวด · สินค้าที่เปิดขาย · หน้าเพิ่มเติมของร้าน */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const shop = await getShop();
  if (!shop) return [];
  const h = await headers();
  const base = `${h.get('x-forwarded-proto') ?? 'https'}://${h.get('host')}`;
  const d = db();
  const [{ data: products }, { data: pages }] = await Promise.all([
    d.from('shop_products').select('id, category, created_at').eq('shop_id', shop.id).eq('active', true).order('sort').limit(5000),
    d.from('shop_pages').select('slug, created_at').eq('shop_id', shop.id).limit(200),
  ]);
  const P = (products ?? []) as { id: string; category: string; created_at: string }[];
  const cats = [...new Set(P.map((p) => p.category).filter(Boolean))];
  return [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    ...cats.map((c) => ({ url: `${base}/?c=${encodeURIComponent(c)}`, changeFrequency: 'daily' as const, priority: 0.7 })),
    ...P.map((p) => ({ url: `${base}${to(`/p/${p.id}`)}`, lastModified: p.created_at, changeFrequency: 'weekly' as const, priority: 0.8 })),
    ...((pages ?? []) as { slug: string; created_at: string }[]).map((p) => ({ url: `${base}${to(`/page/${p.slug}`)}`, lastModified: p.created_at, changeFrequency: 'monthly' as const, priority: 0.5 })),
    { url: `${base}${to('/terms')}`, changeFrequency: 'yearly', priority: 0.2 },
  ];
}
