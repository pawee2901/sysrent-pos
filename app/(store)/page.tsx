import { getShop } from '@/lib/shop';
import { db } from '@/lib/db';
import { parseLayout } from '@/lib/home-layout';
import { Blocks } from '@/components/Blocks';
import { PageFrame } from '@/components/PageFrame';
import { previewTheme } from '@/lib/theme-preview';
import { themeLayout } from '@/lib/layout-templates';

export const dynamic = 'force-dynamic';

/** หน้าแรกร้าน: กล่องที่ร้านจัดไว้ (ยังไม่จัด / ยังไม่รัน 0034 = หัวเว็บ · คนเพิ่งซื้อ · ตัวเลข · สินค้า · ขั้นตอนซื้อ) */
export default async function Home({ searchParams }: { searchParams: Promise<{ c?: string; q?: string; all?: string }> }) {
  const shop = (await getShop())!;
  const { c = '', q = '', all: showAll } = await searchParams;
  const { data } = await db().from('shops').select('home_layout').eq('id', shop.id).maybeSingle();
  // ดูตัวอย่างธีม: ใช้การจัดหน้าของธีมนั้นแทน (ไม่บันทึก)
  const pv = await previewTheme();
  const all = (pv && themeLayout(pv)?.build()) || parseLayout(data?.home_layout);
  // กล่อง "แสดงทุกหน้า" แสดงจากโครงร้าน (layout) อยู่แล้ว
  const view = <Blocks blocks={all.filter((b) => !b.every)} c={c} q={q} all={!!showAll} topbar={!all.some((b) => b.on && b.every === 'top')} />;
  // กดหมวด / ค้นหา = หน้าหมวด + กล่องที่ร้านจัดไว้ในหน้าหมวด
  return c || q.trim() ? <PageFrame page="cat">{view}</PageFrame> : view;
}
