'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';

/** ปุ่มแลกแต้ม · ลิงก์ชวนเพื่อน (คัดลอก / แชร์) */
export function RewardsClient(p: { kind: 'redeem'; points: number; min: number; worth: number } | { kind: 'link'; username: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(location.origin), []);
  if (p.kind === 'link') {
    const link = `${origin}/?inv=${p.username}`;
    const share = async () => {
      if (navigator.share) { try { await navigator.share({ url: link }); return; } catch { /* ปิดหน้าแชร์ → คัดลอกแทน */ } }
      try { await navigator.clipboard.writeText(link); notify('คัดลอกลิงก์แล้ว'); } catch { notify(link, 'info'); }
    };
    return (
      <div className="rw-link">
        <input className="input" readOnly value={link} onFocus={(e) => e.target.select()} aria-label="ลิงก์ชวนเพื่อน" />
        <button type="button" className="btn primary" onClick={share}>แชร์ลิงก์</button>
      </div>
    );
  }
  const ok = p.points >= p.min;
  const redeem = async () => {
    const amt = Math.floor(p.points * p.worth * 100) / 100;
    if (!(await ask(`แลก ${p.points.toLocaleString('th-TH')} แต้ม เป็นเงิน ฿${amt.toLocaleString('th-TH')}?`, { text: 'เงินเข้ากระเป๋าทันที ใช้ซื้อสินค้าในร้านได้', ok: 'แลกแต้ม' }))) return;
    setBusy(true);
    const r = await api('/api/my/rewards', { points: p.points });
    setBusy(false);
    if (!r.ok) return notify(r.error, 'error');
    notify('แลกแต้มแล้ว เงินเข้ากระเป๋าเรียบร้อย');
    router.refresh();
  };
  return <button type="button" className="btn primary" disabled={!ok || busy} onClick={redeem}>{ok ? 'แลกเป็นเงิน' : `ครบ ${p.min.toLocaleString('th-TH')} แต้มแลกได้`}</button>;
}
