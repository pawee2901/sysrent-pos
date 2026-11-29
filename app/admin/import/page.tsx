import { adminShop } from '@/lib/admin-page';
import { adminPerms } from '@/lib/auth';
import { db } from '@/lib/db';
import { renewAllowed } from '@/lib/renewals';
import { KINDS } from '@/lib/import-fields';
import { ImportClient } from './ImportClient';

export const dynamic = 'force-dynamic';

/** หลังบ้าน → ตั้งค่า → ย้ายข้อมูลเดิม: อัปไฟล์ Excel / CSV จากเว็บเดิม (สินค้า · ลูกค้า · ต่อเมล · ออเดอร์) */
export default async function AdminImport() {
  const shop = await adminShop();
  if (!shop) return null;
  const mine = await adminPerms();
  const kinds = KINDS.filter((k) => mine.includes(k.perm) && (k.k !== 'renewals' || renewAllowed(shop.plan))).map((k) => k.k);
  const { data } = kinds.includes('renewals')
    ? await db().from('shop_options').select('id, name, shop_products!inner(name, shop_id)').eq('shop_products.shop_id', shop.id).eq('active', true).order('sort')
    : { data: [] };
  const options = ((data ?? []) as unknown as { id: string; name: string; shop_products: { name: string } }[]).map((o) => ({ id: o.id, label: `${o.shop_products.name} · ${o.name}` }));
  return <ImportClient kinds={kinds} options={options} />;
}
