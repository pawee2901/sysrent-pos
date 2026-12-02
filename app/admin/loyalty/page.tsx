import { adminShop, when } from '@/lib/admin-page';
import { db } from '@/lib/db';
import { shopLoyalty } from '@/lib/loyalty';
import { LoyaltyClient } from './LoyaltyClient';
import { can } from '@/lib/plan';
import { PlanLock } from '@/components/PlanLock';

export const dynamic = 'force-dynamic';

/** หลังบ้าน → ลูกค้า → ชวนเพื่อน · แต้ม: ตั้งรางวัล · ดูยอด · ปรับแต้มลูกค้า */
export default async function AdminLoyalty() {
  const shop = await adminShop('customers');
  if (!shop) return null;
  if (!can(shop.plan, 'loyalty')) return <PlanLock feature="loyalty" />;
  const cfg = await shopLoyalty(shop.id);
  const d = db();
  const [refs, tx, holders] = cfg.ready ? await Promise.all([
    d.from('shop_referrals').select('referrer_id, referred_id, reward, friend_reward, created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(1000),
    d.from('shop_point_tx').select('customer_id, kind, delta, note, created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(30),
    d.from('shop_customers').select('points').eq('shop_id', shop.id).gt('points', 0).limit(20000),
  ]) : [{ data: [] }, { data: [] }, { data: [] }];
  const R = (refs.data ?? []) as { referrer_id: string; referred_id: string; reward: number; friend_reward: number; created_at: string }[];
  const T = (tx.data ?? []) as { customer_id: string; kind: string; delta: number; note: string; created_at: string }[];
  const ids = [...new Set([...R.slice(0, 30).flatMap((r) => [r.referrer_id, r.referred_id]), ...T.map((t) => t.customer_id)])];
  const top = new Map<string, { n: number; paid: number }>();
  for (const r of R) { const x = top.get(r.referrer_id) ?? { n: 0, paid: 0 }; x.n++; x.paid += Number(r.reward) + 0; top.set(r.referrer_id, x); }
  const topList = [...top.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 10);
  const { data: names } = ids.length || topList.length ? await d.from('shop_customers').select('id, username').in('id', [...new Set([...ids, ...topList.map(([id]) => id)])]) : { data: [] };
  const nm = new Map((names ?? []).map((c) => [c.id as string, c.username as string]));
  const pts = (holders.data ?? []) as { points: number }[];
  return (
    <LoyaltyClient
      ready={cfg.ready} cfg={{ ref: cfg.ref, points: cfg.points }}
      stats={{ referred: R.length, paidOut: R.reduce((s, r) => s + Number(r.reward) + Number(r.friend_reward), 0), holders: pts.length, outstanding: pts.reduce((s, p) => s + Number(p.points), 0) }}
      top={topList.map(([id, x]) => ({ name: nm.get(id) ?? '—', n: x.n, paid: x.paid }))}
      refs={R.slice(0, 30).map((r) => ({ by: nm.get(r.referrer_id) ?? '—', friend: nm.get(r.referred_id) ?? '—', reward: Number(r.reward), when: when(r.created_at) }))}
      tx={T.map((t) => ({ name: nm.get(t.customer_id) ?? '—', kind: t.kind, delta: Number(t.delta), note: t.note, when: when(t.created_at) }))}
    />
  );
}
