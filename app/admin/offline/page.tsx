import { adminShop, thMonth } from '@/lib/admin-page';
import { db } from '@/lib/db';
import { can, limitOf, limitText } from '@/lib/plan';
import { PlanLock } from '@/components/PlanLock';
import { OfflineClient, type OffCustomer, type OffOrder } from './OfflineClient';

export const dynamic = 'force-dynamic';

/** หลังบ้าน → ออเดอร์ → ขายนอกเว็บ: บันทึกยอดขายที่ไม่ได้ผ่านเว็บ (ขายในแชท / หน้าร้าน) */
export default async function AdminOffline() {
  const shop = await adminShop('orders');
  if (!shop) return null;
  if (!can(shop.plan, 'offline')) return <PlanLock feature="offline" />;
  const d = db();
  const [cq, oq, mq] = await Promise.all([
    d.from('shop_offline_customers').select('id, name, contact, note, created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(2000),
    d.from('shop_offline_orders').select('id, customer_id, item, qty, amount, cost, method, sold_on, note').eq('shop_id', shop.id).order('sold_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000),
    d.from('shop_offline_orders').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).gte('created_at', `${thMonth()}-01T00:00:00+07:00`),
  ]);
  const ready = !cq.error && !oq.error;
  const orders = (oq.data ?? []).map((o) => ({ ...o, amount: Number(o.amount), cost: o.cost === null ? null : Number(o.cost) })) as OffOrder[];
  const spent = new Map<string, { n: number; total: number }>();
  for (const o of orders) if (o.customer_id) { const x = spent.get(o.customer_id) ?? { n: 0, total: 0 }; x.n++; x.total += o.amount; spent.set(o.customer_id, x); }
  const customers: OffCustomer[] = (cq.data ?? []).map((c) => ({ id: c.id, name: c.name, contact: c.contact, note: c.note, orders: spent.get(c.id)?.n ?? 0, total: spent.get(c.id)?.total ?? 0 }));
  const lim = limitOf(shop.plan, 'offline_orders');
  return <OfflineClient ready={ready} customers={customers} orders={orders} month={thMonth()} quota={{ used: mq.count ?? 0, limit: lim, text: limitText(lim, 'offline_orders') }} ledger={can(shop.plan, 'accounting')} />;
}
