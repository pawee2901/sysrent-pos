import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginUrl, to } from '@/lib/routes';
import { getShop, baht } from '@/lib/shop';
import { getCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { isGuest } from '@/lib/flow';
import { shopLoyalty } from '@/lib/loyalty';
import { RewardsClient } from './RewardsClient';

export const dynamic = 'force-dynamic';

const day = (iso: string) => new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok' });

/** ชวนเพื่อน · แต้มสะสม ของลูกค้า */
export default async function Rewards() {
  const me = await getCustomer();
  if (!me) redirect(loginUrl('/my/rewards'));
  const shop = (await getShop())!;
  const cfg = await shopLoyalty(shop.id);
  if (!cfg.ready || (!cfg.ref.on && !cfg.points.on)) redirect(to('/my'));
  const d = db();
  const [pts, tx, refs, friends] = await Promise.all([
    d.from('shop_customers').select('points').eq('id', me.id).maybeSingle(),
    d.from('shop_point_tx').select('kind, delta, note, created_at').eq('customer_id', me.id).order('created_at', { ascending: false }).limit(20),
    d.from('shop_referrals').select('referred_id, reward, created_at').eq('referrer_id', me.id).order('created_at', { ascending: false }).limit(50),
    d.from('shop_customers').select('id', { count: 'exact', head: true }).eq('referred_by', me.id),
  ]);
  const points = Number(pts.data?.points ?? 0);
  const rewards = (refs.data ?? []) as { referred_id: string; reward: number; created_at: string }[];
  const { data: names } = rewards.length ? await d.from('shop_customers').select('id, username').in('id', rewards.map((r) => r.referred_id)) : { data: [] };
  const nameOf = new Map((names ?? []).map((c) => [c.id as string, c.username as string]));
  const txs = (tx.data ?? []) as { kind: string; delta: number; note: string; created_at: string }[];
  const guest = isGuest(me.username);
  return (
    <div className="pf">
      <div className="sec-head"><h1 style={{ fontSize: 26 }}>ชวนเพื่อน · แต้มสะสม</h1><Link href={to('/my')} className="muted" style={{ fontSize: 14 }}>‹ โปรไฟล์</Link></div>

      {cfg.points.on && (
        <section className="card card-pad rw-box">
          <div className="rw-top">
            <div><small className="muted">แต้มของฉัน</small><b className="num rw-big">{points.toLocaleString('th-TH')}</b>
              <span className="faint">มีค่า {baht(Math.floor(points * cfg.points.worth * 100) / 100)}</span></div>
            <RewardsClient kind="redeem" points={points} min={cfg.points.min} worth={cfg.points.worth} />
          </div>
          <p className="muted rw-how">ทุก {baht(cfg.points.per)} ที่ซื้อ ได้ 1 แต้ม · 1 แต้ม = {baht(cfg.points.worth)} · แลกขั้นต่ำ {cfg.points.min.toLocaleString('th-TH')} แต้ม เงินเข้ากระเป๋าทันที</p>
          {txs.length > 0 && (
            <ul className="rw-list">{txs.map((t, i) => (
              <li key={i}><span>{t.note || (t.kind === 'earn' ? 'ได้แต้ม' : 'ใช้แต้ม')}<small className="faint">{day(t.created_at)}</small></span>
                <b className={Number(t.delta) > 0 ? 'rw-plus' : 'rw-minus'}>{Number(t.delta) > 0 ? '+' : ''}{Number(t.delta).toLocaleString('th-TH')}</b></li>))}</ul>
          )}
        </section>
      )}

      {cfg.ref.on && (
        <section className="card card-pad rw-box">
          <div><b style={{ fontSize: 17 }}>ชวนเพื่อนมาซื้อ รับ {baht(cfg.ref.reward)}</b>
            <p className="muted rw-how">ส่งลิงก์ด้านล่างให้เพื่อน เพื่อนสมัครผ่านลิงก์แล้วซื้อครั้งแรก{cfg.ref.min > 0 ? ` ขั้นต่ำ ${baht(cfg.ref.min)}` : ''} คุณได้ {baht(cfg.ref.reward)} เข้ากระเป๋า{cfg.ref.friend > 0 ? ` · เพื่อนได้ ${baht(cfg.ref.friend)}` : ''}</p></div>
          {guest ? <p className="muted">ตั้งชื่อผู้ใช้ก่อน ถึงจะมีลิงก์ชวนเพื่อน · <Link href={to('/my/password')}>ตั้งบัญชี ›</Link></p>
            : <RewardsClient kind="link" username={me.username} />}
          <div className="pf-stats rw-stats">
            <div className="card pf-stat"><small>สมัครผ่านลิงก์</small><b className="num">{(friends.count ?? 0).toLocaleString('th-TH')}</b><span>คน</span></div>
            <div className="card pf-stat"><small>ซื้อแล้ว</small><b className="num">{rewards.length.toLocaleString('th-TH')}</b><span>คน</span></div>
            <div className="card pf-stat"><small>ได้รับแล้ว</small><b className="num">{baht(rewards.reduce((s, r) => s + Number(r.reward), 0))}</b><span>เข้ากระเป๋า</span></div>
          </div>
          {rewards.length > 0 && (
            <ul className="rw-list">{rewards.map((r, i) => (
              <li key={i}><span>@{nameOf.get(r.referred_id) ?? 'เพื่อน'}<small className="faint">{day(r.created_at)}</small></span><b className="rw-plus">+{baht(Number(r.reward))}</b></li>))}</ul>
          )}
        </section>
      )}
    </div>
  );
}
