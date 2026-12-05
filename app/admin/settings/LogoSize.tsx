'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';

const PRESETS: [number, string][] = [[44, 'เล็ก'], [56, 'ปกติ'], [80, 'ใหญ่'], [110, 'ใหญ่มาก']];

/** ขนาดโลโก้บนหัวเว็บ (ตรงที่อัปโลโก้) · ค่าเดียวกับ จัดหน้าร้าน → สี · หัว/ท้ายเว็บ → ขนาดโลโก้ */
export function LogoSize({ logo, init }: { logo: string; init: number | undefined }) {
  const router = useRouter();
  const [h, setH] = useState(init ?? 56);
  const [saved, setSaved] = useState(init ?? 56);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    const r = await api('/api/admin/settings', { action: 'logo_size', logoH: h });
    setBusy(false);
    if (!r.ok) { notify(r.error, 'error'); return; }
    setSaved(h); notify('บันทึกขนาดโลโก้แล้ว ✓'); router.refresh();
  }

  return (
    <div className="field"><span>ขนาดโลโก้บนหัวเว็บ <small className="faint">({h}px{h === 56 ? ' · ปกติ' : ''})</small></span>
      <div style={{ display: 'grid', gap: 10, padding: 12, borderRadius: 12, border: '1px solid var(--line)' }}>
        {/* ตัวอย่างหัวเว็บ: เห็นขนาดจริงก่อนบันทึก (มือถือย่อเหลือ ~80%) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: h + 24, padding: '0 14px', borderRadius: 10, background: 'var(--surface-2)', overflow: 'hidden', transition: 'height .15s' }}>
          <img src={logo} alt="" style={{ height: h, width: 'auto', maxWidth: h * 4.3, objectFit: 'contain', transition: 'height .15s' }} />
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }} aria-hidden><i style={dot} /><i style={dot} /><i style={{ ...dot, width: 54 }} /></span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {PRESETS.map(([v, l]) => <button key={v} type="button" className={`btn sm${h === v ? ' primary' : ''}`} onClick={() => setH(v)}>{l}</button>)}
          <button type="button" className="btn sm" aria-label="เล็กลง" disabled={h <= 32} onClick={() => setH(Math.max(32, h - 4))}>－</button>
          <button type="button" className="btn sm" aria-label="ใหญ่ขึ้น" disabled={h >= 160} onClick={() => setH(Math.min(160, h + 4))}>＋</button>
          <button type="button" className="btn sm primary" style={{ marginLeft: 'auto' }} disabled={busy || h === saved} onClick={save}>{busy ? 'กำลังบันทึก…' : h === saved ? 'บันทึกแล้ว' : 'บันทึกขนาด'}</button>
        </div>
        <input type="range" min={32} max={160} step={2} value={h} aria-label="ขนาดโลโก้" onChange={(e) => setH(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--accent)' }} />
        <small className="faint" style={{ fontSize: 12 }}>มือถือย่อลงให้พอดีจออัตโนมัติ · ปรับได้อีกที่ จัดหน้าร้าน → สี · หัว/ท้ายเว็บ</small>
      </div>
    </div>
  );
}
const dot: React.CSSProperties = { display: 'block', width: 26, height: 26, borderRadius: 99, background: 'var(--line)' };
