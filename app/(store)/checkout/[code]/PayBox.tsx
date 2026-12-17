'use client';
import { LineIcon } from '@/components/LineIcon';
import { to } from '@/lib/routes';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, baht } from '@/components/Cart';
import { PromptPayPanel, type Qr } from '@/components/PromptPay';
import { ask, done } from '@/components/dialog';

/** เลือกจ่ายด้วยกระเป๋า (ยอดพอ) หรือพร้อมเพย์ (QR ยอดเท่าออเดอร์) */
export function PayBox({ code, total, balance, expiresAt, bank }: { code: string; total: number; balance: number; expiresAt: string; bank: boolean }) {
  const router = useRouter();
  const enough = balance >= total;
  const [method, setMethod] = useState<'wallet' | 'promptpay'>(enough ? 'wallet' : 'promptpay');
  const [qr, setQr] = useState<Qr | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  // สั่งซื้อสำเร็จ → ป๊อปอัพแจ้ง แล้วพาไปหน้าประวัติการซื้อ
  async function success(order: string) {
    await done('สั่งซื้อสำเร็จ', { text: 'ระบบจะพาไปยังหน้าประวัติการซื้อ', ok: 'ไปที่ประวัติการซื้อ' });
    router.replace(to(`/orders?paid=${order}`)); router.refresh();
  }

  async function pay(m = method) {
    if (m === 'wallet' && !(await ask('ต้องการสั่งซื้อ?', { text: `ชำระ ${baht(total)} ด้วยกระเป๋าเงิน`, ok: 'สั่งซื้อ' }))) return;
    setBusy(true); setErr('');
    const r = await api<Qr>(`/api/orders/${code}/pay`, { method: m });
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    if (m === 'wallet') { await success(code); return; }
    setQr(r.data);
  }

  if (qr) {
    return <PromptPayPanel qr={qr} onRenew={() => { setQr(null); pay('promptpay'); }}
      onPaid={(p) => { if (p.order) { success(p.order); } else { setQr(null); setErr(p.orderError ?? 'เงินเข้ากระเป๋าแล้ว'); router.refresh(); } }} />;
  }
  return (
    <>
      <div className="steps"><span className="step on" /><span className="step on" /><span className="step" /></div>
      <div className="pay-total"><span>ยอดชำระ</span><b className="num">{baht(total)}</b></div>
      <h3 style={{ fontSize: 16, marginBottom: 10 }}>วิธีชำระเงิน</h3>
      <button type="button" className={`pay-opt${method === 'promptpay' ? ' on' : ''}`} onClick={() => setMethod('promptpay')} style={{ width: '100%', font: 'inherit', background: 'none' }}>
        <span className="pay-ic"><LineIcon icon="📱" size={20} /></span><span className="grow" style={{ textAlign: 'left' }}><b>{bank ? 'โอนเข้าบัญชีธนาคาร' : 'พร้อมเพย์ (QR)'}</b><small>{bank ? 'โอนตามเลขบัญชี ตรวจสลิปอัตโนมัติ' : 'สแกนจ่าย ตรวจสลิปอัตโนมัติ'}</small></span>
      </button>
      <button type="button" className={`pay-opt${method === 'wallet' ? ' on' : ''}`} disabled={!enough} onClick={() => setMethod('wallet')} style={{ width: '100%', font: 'inherit', background: 'none', opacity: enough ? 1 : .55 }}>
        <span className="pay-ic"><LineIcon icon="💳" size={20} /></span><span className="grow" style={{ textAlign: 'left' }}><b>กระเป๋าเงิน</b><small>คงเหลือ {baht(balance)}{enough ? ' · จ่ายทันที' : ' · ไม่พอ'}</small></span>
      </button>
      <button type="button" className="btn primary lg block" style={{ marginTop: 6 }} disabled={busy} onClick={() => pay()}>
        {busy ? 'กำลังดำเนินการ…' : method === 'wallet' ? `จ่าย ${baht(total)} ด้วยกระเป๋าเงิน` : bank ? 'ดูเลขบัญชีเพื่อโอน' : 'สร้าง QR พร้อมเพย์'}
      </button>
      <p className="faint" style={{ fontSize: 13, marginTop: 10 }}>ชำระภายใน {new Date(expiresAt).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })} น. ไม่งั้นออเดอร์จะถูกยกเลิก</p>
      {err && <p style={{ color: 'var(--bad)', marginTop: 10 }} role="alert">{err}</p>}
    </>
  );
}
