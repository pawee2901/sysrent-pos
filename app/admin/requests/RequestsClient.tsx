'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';

export type Req = { id: string; name: string; contact: string; item: string; detail: string; status: 'new' | 'doing' | 'done' | 'rejected'; reply: string; user: string; when: string };
const STATUS: Record<Req['status'], [string, string]> = { new: ['ใหม่', 'warn'], doing: ['กำลังหา', 'accent'], done: ['เสร็จแล้ว', 'ok'], rejected: ['ไม่รับ', 'plain'] };

/** คำขอพิเศษ: รายการ + เปลี่ยนสถานะ + จดคำตอบ */
export function RequestsClient({ ready, rows, enabled, quota }: { ready: boolean; rows: Req[]; enabled: boolean; quota: { used: number; limit: number | null; text: string } }) {
  const router = useRouter();
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [open, setOpen] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const shown = rows.filter((r) => filter === 'all' || r.status === 'new' || r.status === 'doing');
  const full = quota.limit !== null && quota.used >= quota.limit;

  async function save(r: Req, status: Req['status']) {
    setBusy(true);
    const res = await api('/api/admin/requests', { action: 'update', id: r.id, status, reply: open === r.id ? reply : r.reply });
    setBusy(false);
    if (!res.ok) { notify(res.error, 'error'); return; }
    notify('บันทึกแล้ว'); setOpen(null); router.refresh();
  }
  async function remove(r: Req) {
    if (!(await ask(`ลบคำขอ "${r.item}"?`, { danger: true, ok: 'ลบ' }))) return;
    const res = await api('/api/admin/requests', { action: 'delete', id: r.id });
    if (!res.ok) { notify(res.error, 'error'); return; }
    router.refresh();
  }

  if (!ready) return <div className="card card-pad" style={{ color: 'var(--warn)' }}>ต้องรัน SQL <code>0068_offline_requests.sql</code> ใน Supabase ก่อน</div>;
  return (
    <>
      <div className="page-head"><div><h1>คำขอพิเศษ</h1><p>ลูกค้าบอกว่าอยากได้สินค้าอะไรผ่านกล่อง &quot;ฟอร์มขอสินค้า&quot; ในหน้าร้าน</p></div></div>
      {!enabled && <div className="card card-pad" style={{ marginBottom: 14 }}><b>แพ็กของร้านยังไม่เปิดรับคำขอ</b><p className="muted" style={{ margin: '6px 0 0' }}>ฟอร์มขอสินค้าอยู่ในแพ็กเกจ ฿175 ขึ้นไป · คำขอเดิมยังดูได้ที่นี่</p></div>}
      {enabled && <div className="kpis">
        <div className="card kpi"><span className="lbl">รอดำเนินการ</span><span className="val num">{rows.filter((r) => r.status === 'new' || r.status === 'doing').length}</span><span className="delta mute">คำขอ</span></div>
        <div className="card kpi"><span className="lbl">รับเดือนนี้</span><span className="val num">{quota.used}<span className="muted" style={{ fontSize: 14 }}> / {quota.text.replace('/เดือน', '')}</span></span><span className="delta mute">{full ? 'ครบแล้ว · ฟอร์มปิดรับจนสิ้นเดือน' : 'จำนวนตามแพ็กของร้าน'}</span></div>
      </div>}
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', margin: '16px 0 12px', flexWrap: 'wrap' }}>
        <div className="seg">
          <button type="button" className={filter === 'open' ? 'on' : ''} onClick={() => setFilter('open')}>ยังไม่เสร็จ</button>
          <button type="button" className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>ทั้งหมด ({rows.length})</button>
        </div>
        <span className="muted" style={{ fontSize: 13 }}>วางฟอร์มได้ที่ ตั้งค่า → จัดหน้าร้าน → เพิ่มกล่อง &quot;ฟอร์มขอสินค้า&quot;</span>
      </div>
      <section className="card">
        {!shown.length ? <div className="card-pad"><p className="muted" style={{ margin: 0 }}>{rows.length ? 'ไม่มีคำขอที่ค้างอยู่' : 'ยังไม่มีคำขอ'}</p></div> : shown.map((r) => (
          <div key={r.id} className="card-pad" style={{ borderBottom: '1px solid var(--line)', display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span className={`pill ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span>
              <b style={{ fontSize: 16 }}>{r.item}</b>
              <span className="muted" style={{ marginLeft: 'auto', fontSize: 13 }}>{r.when}</span>
            </div>
            {r.detail && <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{r.detail}</p>}
            <span className="muted" style={{ fontSize: 13.5 }}>ติดต่อกลับ: <b style={{ color: 'var(--text)' }}>{r.contact}</b>{r.name && ` · ${r.name}`}{r.user && ` · สมาชิก @${r.user}`}</span>
            {r.reply && open !== r.id && <span style={{ fontSize: 13.5 }}>📝 {r.reply}</span>}
            {open === r.id ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <textarea className="input" rows={2} maxLength={500} placeholder="จดไว้ว่าตอบลูกค้าอะไร / ราคาเท่าไร (ลูกค้าไม่เห็น)" value={reply} onChange={(e) => setReply(e.target.value)} />
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(Object.keys(STATUS) as Req['status'][]).map((s) => <button key={s} type="button" className={`btn sm${s === r.status ? ' primary' : ''}`} disabled={busy} onClick={() => save(r, s)}>{STATUS[s][0]}</button>)}
                  <button type="button" className="btn sm ghost" onClick={() => setOpen(null)}>ยกเลิก</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn sm" onClick={() => { setOpen(r.id); setReply(r.reply); }}>อัปเดตสถานะ</button>
                <button type="button" className="btn sm ghost" onClick={() => remove(r)}>ลบ</button>
              </div>
            )}
          </div>
        ))}
      </section>
    </>
  );
}
