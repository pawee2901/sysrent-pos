import { getShop } from '@/lib/shop';
import { db } from '@/lib/db';
import { parseSysLayout, type SysPage } from '@/lib/home-layout';
import { Blocks } from '@/components/Blocks';

/**
 * หน้าของระบบ (หน้าหมวด · หน้าสินค้า · ตะกร้า · ประวัติ) + กล่องที่ร้านจัดเพิ่มไว้ในหน้าจัดหน้าร้าน
 * กล่อง "เนื้อหาของหน้า" = ตำแหน่งของเนื้อหาเดิม · ยังไม่รัน 0060 / ไม่ได้จัด = แสดงแบบเดิม
 */
export async function PageFrame({ page, children }: { page: SysPage; children: React.ReactNode }) {
  const shop = await getShop();
  if (!shop) return <>{children}</>;
  const { data, error } = await db().from('shops').select('page_layouts').eq('id', shop.id).maybeSingle();
  if (error) return <>{children}</>;
  const blocks = parseSysLayout((data?.page_layouts as Record<string, unknown> | null)?.[page]);
  const at = blocks.findIndex((b) => b.type === 'content');
  const before = blocks.slice(0, at).filter((b) => b.on), after = blocks.slice(at + 1).filter((b) => b.on);
  if (!before.length && !after.length) return <>{children}</>;
  return (
    <>
      {before.length > 0 && <Blocks blocks={before} topbar={false} />}
      {children}
      {after.length > 0 && <div className="page-after"><Blocks blocks={after} topbar={false} /></div>}
    </>
  );
}
