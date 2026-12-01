'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, baht } from '@/components/Cart';
import { notify } from '@/components/dialog';
import type { Loyalty } from '@/lib/loyalty';
import css from '../fin.module.css';

type Stats = { referred: number; paidOut: number; holders: number; outstanding: number };
type Tab = 'set' | 'ref' | 'pts';
const KIND: Record<string, string> = { earn: 'ได้จากการซื้อ', redeem: 'แลกเป็นเงิน', refund: 'หักคืน (คืนเงิน)', adjust: 'ร้านปรับ' };

/** ชวนเพื่อน · แต้มสะสม: ตั้งค่า · รายการชวนเพื่อน · ความเคลื่อนไหวแต้ม */
export function LoyaltyClient({ ready, cfg, stats, top, refs, tx }: {
  ready: boolean; cfg: Loyalty; stats: Stats; top: { name: string; n: number; paid: number }[];
  refs: { by: string; friend: string; reward: number; when: string }[]; tx: { name: string; kind: string; delta: number; note: string; when: string }[];
}) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>('set');
  const [f, setF] = useState(cfg);
  const [busy, setBusy] = useState(false);
  const [adj, setAdj] = useState({ username: '', delta: '', note: '' });
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const save = async () => {
    setBusy(true);
    const r = await api('/api/admin/loyalty', { action: 'save', ...f });
    setBusy(false);
    if (!r.ok) return notify(r.error, 'error');
    notify('บันทึกแล้ว');
    router.refresh();
  };
  const adjust = async () => {
    const r = await api<{ points: number }>('/api/admin/loyalty', { action: 'adjust', username: adj.username.replace(/^@/, ''), delta: Math.round(num(adj.delta)), note: adj.note });
    if (!r.ok) return notify(r.error, 'error');
    notify(`ปรับแล้ว · เหลือ ${r.data.points.toLocaleString('th-TH')} แต้ม`);
    setAdj({ username: '', delta: '', note: '' });
    router.refresh();
  };
  const ex = Math.max(0, Math.floor(1000 / f.points.per));

  return (
    <div className={css.wrap}>
      <div className="page-head"><div><h1>ชวนเพื่อน · แต้มสะสม</h1><p>ให้ลูกค้าชวนเพื่อนมาซื้อ และสะสมแต้มแลกเป็นเงินในกระเป๋า ช่วยให้กลับมาซื้อซ้ำ</p></div></div>
      {!ready && <p className={`${css.note} ${css.warn}`}>ต้องรัน SQL <code>0065_growth.sql</code> ใน Supabase ก่อน ถึงจะใช้งานได้</p>}

      <div className={css.kpis}>
        <div className={css.kpi}><small>เพื่อนที่ซื้อแล้ว</small><b>{stats.referred.toLocaleString('th-TH')}</b><span>คน</span></div>
        <div className={css.kpi}><small>รางวัลชวนเพื่อนที่จ่ายไป</small><b>{baht(stats.paidOut)}</b><span>เข้ากระเป๋าลูกค้า</span></div>
        <div className={css.kpi}><small>ลูกค้าที่มีแต้ม</small><b>{stats.holders.toLocaleString('th-TH')}</b><span>คน</span></div>
        <div className={css.kpi}><small>แต้มค้างในระบบ</small><b>{stats.outstanding.toLocaleString('th-TH')}</b><span>มีค่า {baht(Math.round(stats.outstanding * f.points.worth))}</span></div>
      </div>

      <div className={css.tabs} role="tablist">
        {([['set', 'ตั้งค่า'], ['ref', 'ชวนเพื่อน'], ['pts', 'ความเคลื่อนไหวแต้ม']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? css.on : ''} onClick={() => setTab(k)}>{l}</button>))}
      </div>

      {tab === 'set' && (
        <div className={css.two} style={{ alignItems: 'start' }}>
          <section className={css.box} style={{ padding: 16, display: 'grid', gap: 12 }}>
            <label className={css.check} style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700 }}>
              <input type="checkbox" checked={f.ref.on} onChange={(e) => setF({ ...f, ref: { ...f.ref, on: e.target.checked } })} /> เปิดระบบชวนเพื่อน</label>
            <p className={css.help}>ลูกค้าได้ลิงก์ของตัวเองที่หน้าโปรไฟล์ เพื่อนสมัครผ่านลิงก์แล้วจ่ายออเดอร์แรกถึงขั้นต่ำ ระบบโอนรางวัลเข้ากระเป๋าให้อัตโนมัติ (เพื่อนหนึ่งคนให้รางวัลครั้งเดียว)</p>
            <div className={css.two}>
              <label className="field"><span>คนชวนได้ (บาท)</span><input className="input" type="number" min={0} value={f.ref.reward} onChange={(e) => setF({ ...f, ref: { ...f.ref, reward: num(e.target.value) } })} /></label>
              <label className="field"><span>เพื่อนได้ (บาท)</span><input className="input" type="number" min={0} value={f.ref.friend} onChange={(e) => setF({ ...f, ref: { ...f.ref, friend: num(e.target.value) } })} /></label>
            </div>
            <label className="field"><span>ยอดออเดอร์แรกขั้นต่ำ (บาท)</span><input className="input" type="number" min={0} value={f.ref.min} onChange={(e) => setF({ ...f, ref: { ...f.ref, min: num(e.target.value) } })} /></label>
            <p className={css.help}>ตั้งรางวัลให้น้อยกว่ากำไรของออเดอร์ขั้นต่ำ กันคนสมัครบัญชีปลอมมาชวนตัวเอง</p>
          </section>

          <section className={css.box} style={{ padding: 16, display: 'grid', gap: 12 }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 700 }}>
              <input type="checkbox" checked={f.points.on} onChange={(e) => setF({ ...f, points: { ...f.points, on: e.target.checked } })} /> เปิดระบบแต้มสะสม</label>
            <p className={css.help}>จ่ายออเดอร์แล้วได้แต้มอัตโนมัติ คืนเงินรายการไหน แต้มของรายการนั้นถูกหักคืน ลูกค้าแลกแต้มเป็นเงินในกระเป๋าได้เองที่หน้าโปรไฟล์</p>
            <div className={css.two}>
              <label className="field"><span>ซื้อทุก (บาท) ได้ 1 แต้ม</span><input className="input" type="number" min={1} value={f.points.per} onChange={(e) => setF({ ...f, points: { ...f.points, per: num(e.target.value) } })} /></label>
              <label className="field"><span>1 แต้ม มีค่า (บาท)</span><input className="input" type="number" min={0.01} step={0.01} value={f.points.worth} onChange={(e) => setF({ ...f, points: { ...f.points, worth: num(e.target.value) } })} /></label>
            </div>
            <label className="field"><span>แลกขั้นต่ำ (แต้ม)</span><input className="input" type="number" min={1} value={f.points.min} onChange={(e) => setF({ ...f, points: { ...f.points, min: Math.round(num(e.target.value)) } })} /></label>
            <p className={css.note}>ตัวอย่าง: ลูกค้าซื้อ {baht(1000)} ได้ {ex.toLocaleString('th-TH')} แต้ม = เงินคืน {baht(Math.round(ex * f.points.worth * 100) / 100)} ({((ex * f.points.worth) / 10).toFixed(1)}%)</p>
          </section>

          <div style={{ gridColumn: '1 / -1' }}><button type="button" className="btn primary" disabled={!ready || busy} onClick={save}>บันทึก</button></div>
        </div>
      )}

      {tab === 'ref' && (
        <div className={css.two} style={{ alignItems: 'start' }}>
          <section className={css.box}>
            <div className={css.dateHead}><span>คนชวนเก่งที่สุด</span><span>เพื่อนที่ซื้อ</span></div>
            {!top.length ? <p className={css.empty}>ยังไม่มี</p> : <div className={css.rows}>{top.map((t, i) => (
              <div key={i} className={css.row}><span className={css.ic}>{i + 1}</span><div className={css.main}><b>@{t.name}</b><small>ได้รางวัลแล้ว {baht(t.paid)}</small></div><div className={css.amt}>{t.n} คน</div></div>))}</div>}
          </section>
          <section className={css.box}>
            <div className={css.dateHead}><span>ล่าสุด</span><span>รางวัล</span></div>
            {!refs.length ? <p className={css.empty}>ยังไม่มีเพื่อนที่ซื้อผ่านลิงก์</p> : <div className={css.rows}>{refs.map((r, i) => (
              <div key={i} className={css.row}><div className={css.main}><b>@{r.by} ชวน @{r.friend}</b><small>{r.when}</small></div><div className={css.amt}>{baht(r.reward)}</div></div>))}</div>}
          </section>
        </div>
      )}

      {tab === 'pts' && (
        <>
          <section className={css.box} style={{ padding: 16, display: 'grid', gap: 10 }}>
            <b>เพิ่ม / หักแต้มลูกค้า</b>
            <div className={css.bar}>
              <input className="input" style={{ flex: '1 1 160px' }} placeholder="ชื่อผู้ใช้ เช่น somchai01" value={adj.username} onChange={(e) => setAdj({ ...adj, username: e.target.value })} />
              <input className="input" style={{ flex: '0 1 130px' }} type="number" placeholder="+100 หรือ -50" value={adj.delta} onChange={(e) => setAdj({ ...adj, delta: e.target.value })} />
              <input className="input" style={{ flex: '1 1 160px' }} placeholder="เหตุผล (ไม่บังคับ)" value={adj.note} onChange={(e) => setAdj({ ...adj, note: e.target.value })} />
              <button type="button" className="btn primary" disabled={!ready || !adj.username || !num(adj.delta)} onClick={adjust}>ปรับแต้ม</button>
            </div>
          </section>
          <section className={css.box}>
            {!tx.length ? <p className={css.empty}>ยังไม่มีความเคลื่อนไหว</p> : <div className={css.rows}>{tx.map((t, i) => (
              <div key={i} className={css.row}><div className={css.main}><b>@{t.name}</b><small>{KIND[t.kind] ?? t.kind}{t.note ? ` · ${t.note}` : ''} · {t.when}</small></div>
                <div className={css.amt} style={{ color: t.delta > 0 ? 'var(--ok)' : 'var(--bad)' }}>{t.delta > 0 ? '+' : ''}{t.delta.toLocaleString('th-TH')}</div></div>))}</div>}
          </section>
        </>
      )}
    </div>
  );
}
