import { RouteLoading } from '@/components/RouteLoading';
import { LoaderMark } from '@/components/PageLoader';
import { getShop } from '@/lib/shop';
import { db } from '@/lib/db';
import { can } from '@/lib/plan';

/** ระหว่างเปลี่ยนหน้าในร้าน: ใช้ตัวโหลดแบบเดียวกับที่ร้านเลือกไว้ (โลโก้ · การ์ตูน ฯลฯ) · ไม่ได้ตั้ง = วงหมุน */
export default async function Loading() {
  const shop = await getShop();
  let kind = 'none';
  if (shop && can(shop.plan, 'appearance')) {
    const { data, error } = await db().from('shops').select('loader').eq('id', shop.id).maybeSingle();
    if (!error && data?.loader) kind = data.loader;
  }
  return <RouteLoading>{kind !== 'none' ? <LoaderMark kind={kind} logo={shop?.logo_url ?? ''} /> : undefined}</RouteLoading>;
}
