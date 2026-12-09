'use client';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { api, baht } from '@/components/Cart';
import { PromptPayPanel, type Qr, type Paid } from '@/components/PromptPay';

export function TopupBox() {
  const router = useRouter();
  const [amount, setAmount] = useState('100');
  const [qr, setQr] = useState<Qr | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [done, setDone] = useState<Paid | null>(null);

  async function create() {
    setBusy(true); setMsg('');
    const r = await api<Qr>('/api/topup', { amount: Number(amount) });
    setBusy(false);
    if (!r.ok) { setMsg(r.error); return; }
    setQr(r.data);
  }
  const pop = done && typeof document !== 'undefined' && createPortal(<TopupDone paid={done} onClose={() => setDone(null)} />, document.body);
  if (qr) return <PromptPayPanel qr={qr} onRenew={create} onPaid={(p) => { setQr(null); setDone(p); setMsg(`เติมเงิน ${baht(p.amount)} สำเร็จ`); router.refresh(); }} />;
  return (
    <>
      {pop}
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {[50, 100, 300, 500, 1000].map((v) => <button key={v} type="button" className={`chip${Number(amount) === v ? ' on' : ''}`} onClick={() => setAmount(String(v))}>{baht(v)}</button>)}
      </div>
      <label className="field" style={{ marginTop: 12 }}><span>จำนวนเงิน (บาท)</span><input className="input" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))} /></label>
      <button type="button" className="btn primary lg block" style={{ marginTop: 14 }} disabled={busy || Number(amount) < 10} onClick={create}>{busy ? 'กำลังสร้าง QR…' : 'สร้าง QR พร้อมเพย์'}</button>
      {msg && <p className="muted" role="status" style={{ marginTop: 10 }}>{msg}</p>}
    </>
  );
}

/** ป๊อปอัปแจ้งว่าเติมเงินสำเร็จ (ยอดที่เติม + ยอดคงเหลือ) */
function TopupDone({ paid, onClose }: { paid: Paid; onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div className="popup-bg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="popup card topup-done" role="alertdialog" aria-modal="true" aria-label="เติมเงินสำเร็จ">
        <div className="topup-done-ic" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="38" height="38" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
        </div>
        <b className="topup-done-t">เติมเงินสำเร็จ</b>
        <div className="topup-done-amt num">+{baht(paid.amount)}</div>
        {paid.balance != null && <span className="muted">ยอดเงินในกระเป๋าตอนนี้ <b style={{ color: 'var(--text)' }}>{baht(paid.balance)}</b></span>}
        <button type="button" className="btn primary block" style={{ marginTop: 8 }} onClick={onClose} autoFocus>ตกลง</button>
      </div>
    </div>
  );
}
