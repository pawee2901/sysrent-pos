'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, baht } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';
import { to } from '@/lib/routes';
import type { WebRenewal } from '@/lib/renewal-web';

/** รายการต่อเมลของลูกค้า: สถานะวันหมด · เลือกแพ็กเกจ · ต่อด้วยกระเป๋าเงิน · ผูกรายการใหม่ด้วยรหัส */
export function RenewClient({ list, balance }: { list: WebRenewal[]; balance: number }) {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState('');
  const [pick, setPick] = useState<Record<string, string>>(() => Object.fromEntries(list.map((r) => [r.id, r.choices[0]?.id ?? ''])));
  const [need, setNeed] = useState<Record<string, number>>({});

  async function link(e: React.FormEvent) {
    e.preventDefault();
    setBusy('link');
    const r = await api<{ email: string }>('/api/renewals', { action: 'link', code });
    setBusy('');
    if (!r.ok) { notify(r.error, 'error'); return; }
    setCode(''); notify(`เพิ่ม ${r.data.email} แล้ว`); router.refresh();
  }
  async function renew(w: WebRenewal) {
    const c = w.choices.find((x) => x.id === pick[w.id]);
    if (!c) return;
    const total = c.price + w.fee;
    if (!(await ask(`ต่อ ${w.email}?`, { text: `${c.product} · ${c.name} · หักกระเป๋าเงิน ${baht(total)}`, ok: 'ต่อเลย' }))) return;
    setBusy(w.id);
    const r = await api<{ until: string; need: number | null }>('/api/renewals', { action: 'renew', id: w.id, optionId: c.id });
    setBusy('');
    if (!r.ok) { if (r.data.need) setNeed({ ...need, [w.id]: r.data.need }); notify(r.error, 'error'); return; }
    notify(`ต่อแล้ว ใช้ได้ถึง ${r.data.until}`); router.refresh();
  }

  return (
    <div className="rw-list">
      {!list.length && <div className="card rw-empty"><b>ยังไม่มีเมลที่ต่อกับร้าน</b><p className="muted">ใส่รหัสที่ได้จากร้าน (เช่น R48213) ด้านล่าง เพื่อดูวันหมดอายุและต่อเองได้ในเว็บ</p></div>}
      {list.map((w) => {
        const c = w.choices.find((x) => x.id === pick[w.id]);
        const total = (c?.price ?? 0) + w.fee;
        const tone = w.removed || w.fee > 0 ? 'bad' : w.left <= 3 ? 'warn' : 'ok';
        const label = w.removed ? 'ลบเมลแล้ว' : w.left < 0 ? `หมดแล้ว ${-w.left} วัน` : w.left === 0 ? 'หมดวันนี้' : `อีก ${w.left} วัน`;
        return (
          <section key={w.id} className={`card rw-card t-${tone}`}>
            <div className="rw-top"><div><b>{w.email}</b>{w.fam && <small>อยู่ในเมลร้าน {w.fam}</small>}</div><span className={`pill ${tone}`}>{label}</span></div>
            <dl className="rw-info">
              <div><dt>หมดอายุ</dt><dd>{w.expiresTh}</dd></div>
              <div><dt>ต่อราคาปกติได้ถึง</dt><dd>{w.deadlineTh}</dd></div>
            </dl>
            {w.fee > 0 && <p className="rw-fee">+{baht(w.fee)} ({w.feeWhy}){w.removed ? ' · ร้านจะเพิ่มเมลกลับให้หลังต่อ' : ''}</p>}
            {w.choices.length > 0 ? <>
              <div className="rw-choices" role="radiogroup" aria-label="แพ็กเกจต่อ">{w.choices.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={pick[w.id] === x.id} className={pick[w.id] === x.id ? 'on' : ''} onClick={() => setPick({ ...pick, [w.id]: x.id })}>
                  <span>{x.name}<small>{x.days} วัน</small></span><b>{baht(x.price)}</b></button>))}</div>
              {balance >= total
                ? <button type="button" className="btn primary lg block" disabled={busy === w.id} onClick={() => renew(w)}>{busy === w.id ? 'กำลังต่อ…' : `ต่อเลย · หักกระเป๋า ${baht(total)}`}</button>
                : <Link href={to('/wallet')} className="btn primary lg block">เติมเงินอีก {baht(need[w.id] ?? Math.max(0, total - balance))} เพื่อต่อ</Link>}
            </> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>ร้านยังไม่มีแพ็กเกจต่อสำหรับรายการนี้ กรุณาติดต่อร้าน</p>}
          </section>);
      })}
      <form className="card rw-link" onSubmit={link}>
        <b>เพิ่มเมลที่ต่อกับร้าน</b>
        <small className="muted">ใส่รหัสที่ร้านให้ (รหัสเดียวกับที่ใช้ผูก LINE) · 1 รหัส = 1 เมล</small>
        <div><input className="input" value={code} maxLength={6} placeholder="เช่น R48213" autoCapitalize="characters" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^R0-9]/g, ''))} />
          <button type="submit" className="btn" disabled={busy === 'link' || code.length < 6}>{busy === 'link' ? 'กำลังเพิ่ม…' : 'เพิ่ม'}</button></div>
      </form>
    </div>
  );
}
