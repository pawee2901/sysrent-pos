import { adminShop, thMonth, when } from '@/lib/admin-page';
import { db } from '@/lib/db';
import { can, limitOf, limitText } from '@/lib/plan';
import { RequestsClient, type Req } from './RequestsClient';

export const dynamic = 'force-dynamic';

/** หลังบ้าน → ออเดอร์ → คำขอพิเศษ: ลูกค้าส่งจากกล่อง "ฟอร์มขอสินค้า" ในหน้าร้าน */
export default async function AdminRequests() {
  const shop = await adminShop('orders');
  if (!shop) return null;
  const d = db();
  const [rq, mq] = await Promise.all([
    d.from('shop_requests').select('id, name, contact, item, detail, status, reply, created_at, shop_customers(username)').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(500),
    d.from('shop_requests').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).gte('created_at', `${thMonth()}-01T00:00:00+07:00`),
  ]);
  type Row = { id: string; name: string; contact: string; item: string; detail: string; status: Req['status']; reply: string; created_at: string; shop_customers: { username: string } | null };
  const rows: Req[] = ((rq.data ?? []) as unknown as Row[]).map((r) => ({ id: r.id, name: r.name, contact: r.contact, item: r.item, detail: r.detail, status: r.status, reply: r.reply, user: r.shop_customers?.username ?? '', when: when(r.created_at) }));
  const lim = limitOf(shop.plan, 'requests');
  return <RequestsClient ready={!rq.error} rows={rows} enabled={can(shop.plan, 'requests')} quota={{ used: mq.count ?? 0, limit: lim, text: limitText(lim, 'requests') }} />;
}
