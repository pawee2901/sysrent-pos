'use client';
import { useState } from 'react';

/** กล่อง "ฟอร์มขอสินค้า" ในหน้าร้าน → POST /api/requests → หลังบ้าน คำขอพิเศษ (หน้าตาตามธีมของร้าน) */
export function RequestForm({ title, text, label, loggedIn }: { title?: string; text?: string; label?: string; loggedIn: boolean }) {
  const [f, setF] = useState({ item: '', detail: '', name: '', contact: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    const r = await fetch('/api/requests', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setBusy(false);
    if (r?.ok) { setMsg({ ok: true, text: 'ส่งคำขอแล้ว ร้านจะติดต่อกลับทางช่องทางที่ให้ไว้' }); setF({ item: '', detail: '', name: '', contact: '', website: '' }); }
    else setMsg({ ok: false, text: (j as { error?: string }).error ?? 'ส่งไม่สำเร็จ กรุณาลองใหม่' });
  }

  return (
    <section className="card hb hb-req">
      <div className="hb-req-head">
        <span className="hb-req-ic" aria-hidden>📨</span>
        <div>{title && <h2>{title}</h2>}{text && <p className="muted">{text}</p>}</div>
      </div>
      <form className="hb-req-form" onSubmit={send}>
        <label className="field"><span>อยากได้สินค้าอะไร</span><input className="input" required maxLength={120} placeholder="เช่น YouTube Premium ครอบครัว 1 ปี" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} /></label>
        <label className="field"><span>รายละเอียด (ไม่บังคับ)</span><textarea className="input" rows={2} maxLength={1000} placeholder="จำนวน · งบประมาณ · วันที่อยากได้" value={f.detail} onChange={(e) => setF({ ...f, detail: e.target.value })} /></label>
        <div className="hb-req-two">
          {!loggedIn && <label className="field"><span>ชื่อ (ไม่บังคับ)</span><input className="input" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>}
          <label className="field"><span>ติดต่อกลับทาง</span><input className="input" required minLength={3} maxLength={120} placeholder="LINE ID / เบอร์โทร / อีเมล" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
        </div>
        {/* ช่องดักบอท: คนจริงมองไม่เห็น */}
        <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }} />
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'กำลังส่ง…' : label || 'ส่งคำขอ'}</button>
        {msg && <p className={msg.ok ? 'hb-req-ok' : 'hb-req-err'} role="status">{msg.text}</p>}
      </form>
    </section>
  );
}
