'use client';
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, baht } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';

export type OffCustomer = { id: string; name: string; contact: string; note: string; orders: number; total: number };
export type OffOrder = { id: string; customer_id: string | null; item: string; qty: number; amount: number; cost: number | null; method: 'transfer' | 'cash' | 'wallet' | 'other'; sold_on: string; note: string };

const METHOD: Record<OffOrder['method'], string> = { transfer: 'โอน', cash: 'เงินสด', wallet: 'วอเลท', other: 'อื่น ๆ' };
const today = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const thDate = (s: string) => new Date(`${s}T12:00:00+07:00`).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
type OForm = { id?: string; customer_id: string; item: string; qty: string; amount: string; cost: string; method: OffOrder['method']; sold_on: string; note: string };
type CForm = { id?: string; name: string; contact: string; note: string };
const blankO = (): OForm => ({ customer_id: '', item: '', qty: '1', amount: '', cost: '', method: 'transfer', sold_on: today(), note: '' });

/** ขายนอกเว็บ: สรุปเดือนนี้ · ออเดอร์ · ลูกค้าออฟไลน์ */
export function OfflineClient({ ready, customers, orders, month, quota, ledger }: {
  ready: boolean; customers: OffCustomer[]; orders: OffOrder[]; month: string; quota: { used: number; limit: number | null; text: string }; ledger: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<'orders' | 'customers'>('orders');
  const [of, setOf] = useState<OForm | null>(null);
  const [cf, setCf] = useState<CForm | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const name = useMemo(() => new Map(customers.map((c) => [c.id, c.name])), [customers]);
  const thisMonth = orders.filter((o) => o.sold_on.startsWith(month));
  const sum = thisMonth.reduce((s, o) => s + o.amount, 0);
  const profit = thisMonth.reduce((s, o) => s + (o.cost === null ? 0 : o.amount - o.cost), 0);
  const full = quota.limit !== null && quota.used >= quota.limit;
  const term = q.trim().toLowerCase();
  const shownO = orders.filter((o) => !term || o.item.toLowerCase().includes(term) || (name.get(o.customer_id ?? '') ?? '').toLowerCase().includes(term));
  const shownC = customers.filter((c) => !term || c.name.toLowerCase().includes(term) || c.contact.toLowerCase().includes(term));

  async function call(body: object, ok: string) {
    setBusy(true);
    const r = await api('/api/admin/offline', body);
    setBusy(false);
    if (!r.ok) { notify(r.error, 'error'); return false; }
    notify(ok); router.refresh(); return true;
  }
  async function saveOrder(e: React.FormEvent) {
    e.preventDefault(); if (!of) return;
    const body = { customer_id: of.customer_id || null, item: of.item, qty: Number(of.qty) || 1, amount: Number(of.amount) || 0, cost: of.cost.trim() === '' ? null : Number(of.cost), method: of.method, sold_on: of.sold_on, note: of.note };
    if (await call(of.id ? { action: 'order_update', id: of.id, ...body } : { action: 'order_add', ...body }, of.id ? 'แก้ไขแล้ว' : 'บันทึกการขายแล้ว')) setOf(null);
  }
  async function saveCustomer(e: React.FormEvent) {
    e.preventDefault(); if (!cf) return;
    const body = { name: cf.name, contact: cf.contact, note: cf.note };
    if (await call(cf.id ? { action: 'customer_update', id: cf.id, ...body } : { action: 'customer_add', ...body }, cf.id ? 'แก้ไขแล้ว' : 'เพิ่มลูกค้าแล้ว')) setCf(null);
  }

  if (!ready) return <div className="card card-pad" style={{ color: 'var(--warn)' }}>ต้องรัน SQL <code>0068_offline_requests.sql</code> ใน Supabase ก่อน</div>;
  return (
    <>
      <div className="page-head">
        <div><h1>ขายนอกเว็บ</h1><p>จดยอดขายที่ขายในแชท / หน้าร้าน ให้อยู่ในระบบเดียวกับร้าน{ledger ? ' · ลงบัญชีรายรับให้อัตโนมัติ' : ''}</p></div>
        <div className="acts">
          <button type="button" className="btn" onClick={() => { setOf(null); setCf({ name: '', contact: '', note: '' }); }}>+ ลูกค้า</button>
          <button type="button" className="btn primary" disabled={full} title={full ? 'ครบจำนวนของแพ็กเดือนนี้' : undefined} onClick={() => { setCf(null); setOf(blankO()); }}>+ บันทึกการขาย</button>
        </div>
      </div>

      <div className="kpis">
        <div className="card kpi"><span className="lbl">ยอดขายเดือนนี้</span><span className="val num">{baht(sum)}</span><span className="delta mute">{thisMonth.length} รายการ</span></div>
        <div className="card kpi"><span className="lbl">กำไรเดือนนี้</span><span className="val num">{baht(profit)}</span><span className="delta mute">เฉพาะรายการที่ใส่ต้นทุน</span></div>
        <div className="card kpi"><span className="lbl">ลูกค้าออฟไลน์</span><span className="val num">{customers.length}</span><span className="delta mute">คน</span></div>
        <div className="card kpi"><span className="lbl">บันทึกเดือนนี้</span><span className="val num">{quota.used}<span className="muted" style={{ fontSize: 14 }}> / {quota.text.replace('/เดือน', '')}</span></span><span className="delta mute">{full ? 'ครบตามแพ็กแล้ว · อัปเกรดเพื่อเพิ่ม' : 'จำนวนตามแพ็กของร้าน'}</span></div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', margin: '16px 0 12px' }}>
        <div className="seg">
          <button type="button" className={tab === 'orders' ? 'on' : ''} onClick={() => setTab('orders')}>ออเดอร์นอกเว็บ ({orders.length})</button>
          <button type="button" className={tab === 'customers' ? 'on' : ''} onClick={() => setTab('customers')}>ลูกค้าออฟไลน์ ({customers.length})</button>
        </div>
        <input className="input" style={{ marginLeft: 'auto', maxWidth: 260 }} placeholder="ค้นหา" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      {tab === 'orders' ? (
        <div className="card" style={{ overflowX: 'auto' }}>
          {shownO.length ? <table className="tbl">
            <thead><tr><th>วันที่</th><th>รายการ</th><th>ลูกค้า</th><th>ช่องทาง</th><th className="r">ยอด</th><th className="r">กำไร</th><th /></tr></thead>
            <tbody>{shownO.map((o) => (
              <tr key={o.id} onClick={() => setOf({ id: o.id, customer_id: o.customer_id ?? '', item: o.item, qty: String(o.qty), amount: String(o.amount), cost: o.cost === null ? '' : String(o.cost), method: o.method, sold_on: o.sold_on, note: o.note })}>
                <td>{thDate(o.sold_on)}</td>
                <td><b>{o.item}</b>{o.qty > 1 && <small>× {o.qty}</small>}{o.note && <small>{o.note}</small>}</td>
                <td>{o.customer_id ? name.get(o.customer_id) ?? '—' : <span className="faint">ไม่ระบุ</span>}</td>
                <td>{METHOD[o.method]}</td>
                <td className="r">{baht(o.amount)}</td>
                <td className="r">{o.cost === null ? <span className="faint">–</span> : baht(o.amount - o.cost)}</td>
                <td className="r"><button type="button" className="btn sm ghost" disabled={busy} onClick={async (e) => { e.stopPropagation(); if (await ask(`ลบรายการ "${o.item}"?`, { danger: true, ok: 'ลบ' })) call({ action: 'order_delete', id: o.id }, 'ลบแล้ว'); }}>ลบ</button></td>
              </tr>))}</tbody>
          </table> : <p className="muted" style={{ padding: 20, textAlign: 'center' }}>{orders.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีการขายนอกเว็บ · กด "+ บันทึกการขาย" เพื่อเริ่ม'}</p>}
        </div>
      ) : (
        <div className="card" style={{ overflowX: 'auto' }}>
          {shownC.length ? <table className="tbl">
            <thead><tr><th>ชื่อ</th><th>ติดต่อ</th><th className="r">ซื้อ</th><th className="r">ยอดรวม</th><th /></tr></thead>
            <tbody>{shownC.map((c) => (
              <tr key={c.id} onClick={() => setCf({ id: c.id, name: c.name, contact: c.contact, note: c.note })}>
                <td><b>{c.name}</b>{c.note && <small>{c.note}</small>}</td><td>{c.contact || <span className="faint">–</span>}</td>
                <td className="r">{c.orders} ครั้ง</td><td className="r">{baht(c.total)}</td>
                <td className="r"><button type="button" className="btn sm ghost" disabled={busy} onClick={async (e) => { e.stopPropagation(); if (await ask(`ลบลูกค้า "${c.name}"? (ออเดอร์เดิมยังอยู่ แต่จะไม่ผูกชื่อ)`, { danger: true, ok: 'ลบ' })) call({ action: 'customer_delete', id: c.id }, 'ลบแล้ว'); }}>ลบ</button></td>
              </tr>))}</tbody>
          </table> : <p className="muted" style={{ padding: 20, textAlign: 'center' }}>{customers.length ? 'ไม่พบลูกค้าที่ค้นหา' : 'ยังไม่มีลูกค้าออฟไลน์ · เพิ่มไว้เพื่อดูยอดซื้อรวมของแต่ละคน'}</p>}
        </div>
      )}

      <div className={`drawer-bg${of || cf ? ' open' : ''}`} onClick={() => { setOf(null); setCf(null); }} />
      <aside className={`drawer${of || cf ? ' open' : ''}`} aria-hidden={!(of || cf)}>
        {of && <form onSubmit={saveOrder} style={{ display: 'contents' }}>
          <div className="drawer-head"><b style={{ flex: 1, fontSize: 17 }}>{of.id ? 'แก้ไขการขาย' : 'บันทึกการขายนอกเว็บ'}</b><button type="button" className="icon-btn" onClick={() => setOf(null)} aria-label="ปิด">✕</button></div>
          <div className="drawer-body">
            <label className="field"><span>สินค้า / รายการ</span><input className="input" required maxLength={200} placeholder="เช่น Netflix 30 วัน" value={of.item} onChange={(e) => setOf({ ...of, item: e.target.value })} /></label>
            <div className="two">
              <label className="field"><span>ยอดขาย (บาท)</span><input className="input" required inputMode="decimal" value={of.amount} onChange={(e) => setOf({ ...of, amount: e.target.value.replace(/[^\d.]/g, '') })} /></label>
              <label className="field"><span>ต้นทุน (ไม่บังคับ)</span><input className="input" inputMode="decimal" value={of.cost} onChange={(e) => setOf({ ...of, cost: e.target.value.replace(/[^\d.]/g, '') })} /></label>
            </div>
            <div className="two">
              <label className="field"><span>จำนวน</span><input className="input" inputMode="numeric" value={of.qty} onChange={(e) => setOf({ ...of, qty: e.target.value.replace(/\D/g, '') })} /></label>
              <label className="field"><span>วันที่ขาย</span><input className="input" type="date" required value={of.sold_on} onChange={(e) => setOf({ ...of, sold_on: e.target.value })} /></label>
            </div>
            <label className="field"><span>ลูกค้า</span><select className="input" value={of.customer_id} onChange={(e) => setOf({ ...of, customer_id: e.target.value })}><option value="">ไม่ระบุ</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.contact ? ` · ${c.contact}` : ''}</option>)}</select></label>
            <div className="field"><span>รับเงินทาง</span><div className="seg" style={{ width: 'fit-content' }}>{(Object.keys(METHOD) as OffOrder['method'][]).map((k) => <button key={k} type="button" className={of.method === k ? 'on' : ''} onClick={() => setOf({ ...of, method: k })}>{METHOD[k]}</button>)}</div></div>
            <label className="field"><span>หมายเหตุ</span><input className="input" maxLength={300} value={of.note} onChange={(e) => setOf({ ...of, note: e.target.value })} /></label>
            {ledger && <p className="muted" style={{ margin: 0, fontSize: 13 }}>ยอดขายจะลงในเมนูบัญชี หมวด &quot;ขายนอกเว็บ&quot; ให้เอง</p>}
          </div>
          <div className="drawer-foot"><button type="submit" className="btn primary" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></div>
        </form>}
        {cf && <form onSubmit={saveCustomer} style={{ display: 'contents' }}>
          <div className="drawer-head"><b style={{ flex: 1, fontSize: 17 }}>{cf.id ? 'แก้ไขลูกค้า' : 'เพิ่มลูกค้าออฟไลน์'}</b><button type="button" className="icon-btn" onClick={() => setCf(null)} aria-label="ปิด">✕</button></div>
          <div className="drawer-body">
            <label className="field"><span>ชื่อ</span><input className="input" required maxLength={80} value={cf.name} onChange={(e) => setCf({ ...cf, name: e.target.value })} /></label>
            <label className="field"><span>ช่องทางติดต่อ (LINE / เบอร์ / FB)</span><input className="input" maxLength={120} value={cf.contact} onChange={(e) => setCf({ ...cf, contact: e.target.value })} /></label>
            <label className="field"><span>หมายเหตุ</span><input className="input" maxLength={300} value={cf.note} onChange={(e) => setCf({ ...cf, note: e.target.value })} /></label>
          </div>
          <div className="drawer-foot"><button type="submit" className="btn primary" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึก'}</button></div>
        </form>}
      </aside>
    </>
  );
}
