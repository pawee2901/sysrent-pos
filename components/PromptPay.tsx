'use client';
import { useEffect, useRef, useState } from 'react';
import { api, baht } from '@/components/Cart';

export type BankInfo = { code: string; name: string; short: string; color: string; account: string; holder: string };
export type Qr = { topupId: string; amount: number; expiresAt: string; deadline: string; qrSvg: string; auto?: boolean; slip?: boolean; bank?: BankInfo };
export type Paid = { amount: number; balance?: number; order?: string; orderError?: string };

const left = (iso: string) => Math.max(0, new Date(iso).getTime() - Date.now());

/** QR พร้อมเพย์ของร้าน + นับถอยหลัง · เงินเข้าอัตโนมัติ (ระบบเช็คเงินเข้าเอง) และ/หรือ อัปสลิป (SlipOK) */
export function PromptPayPanel({ qr, onPaid, onRenew }: { qr: Qr; onPaid: (p: Paid) => void; onRenew: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  void now;
  const qLeft = left(qr.expiresAt), sLeft = left(qr.deadline);
  const mm = Math.floor(qLeft / 60_000), ss = Math.floor((qLeft % 60_000) / 1000);
  const slip = qr.slip ?? true;
  const done = useRef(false);
  const paidCb = useRef(onPaid);
  paidCb.current = onPaid;

  // เงินเข้าอัตโนมัติ: ถามสถานะทุก 4 วินาที จนกว่าเงินเข้า / เลยเวลา
  useEffect(() => {
    if (!qr.auto) return;
    const t = setInterval(async () => {
      if (done.current || left(qr.deadline) <= 0) return;
      const r = await api<Paid & { status: string }>(`/api/topup/${qr.topupId}`, undefined, 'GET');
      if (r.ok && r.data.status === 'paid' && !done.current) { done.current = true; paidCb.current(r.data); }
    }, 4000);
    return () => clearInterval(t);
  }, [qr.auto, qr.topupId, qr.deadline]);

  async function send() {
    if (!file) { ref.current?.click(); return; }
    setBusy(true); setErr('');
    const fd = new FormData(); fd.append('slip', file);
    const r = await api<Paid & { waiting?: boolean; message?: string }>(`/api/topup/${qr.topupId}/slip`, fd);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    // สลิปถูกต้องแต่เงินยังไม่เข้า → รอ (หน้านี้ถามสถานะต่อเอง เงินเข้าแล้วเปลี่ยนหน้าให้)
    if (r.data.waiting) { setNote(r.data.message ?? 'สลิปถูกต้อง รอเงินเข้าสักครู่'); setFile(null); return; }
    if (!done.current) { done.current = true; onPaid(r.data); }
  }

  return (
    <>
      {qr.bank ? <BankCard bank={qr.bank} amount={qr.amount} dim={!qLeft} /> : <>
      <div className="qr"><div className="qr-head">พร้อมเพย์ · PromptPay</div>
        <div className="qr-box" style={{ opacity: qLeft ? 1 : .2 }} dangerouslySetInnerHTML={{ __html: qr.qrSvg }} />
        <div className="qr-amt">{baht(qr.amount)}</div></div>
      {qLeft > 0 && <SaveQr svg={qr.qrSvg} amount={qr.amount} />}</>}
      {qr.auto && <p className="qr-exact">โอน <b className="num">฿{qr.amount.toFixed(2)}</b> ให้ตรงทุกสตางค์<br /><span className="muted">เศษสตางค์คือรหัสของคุณ ระบบใช้จับคู่เงินเข้า · เศษเข้ากระเป๋าคุณ ไม่หาย</span></p>}
      {qLeft > 0
        ? <p className="timer">โอนภายใน <b className="num">{mm}:{String(ss).padStart(2, '0')}</b> นาที · ยอดต้องตรงตาม{qr.bank ? 'ที่แจ้ง' : ' QR'}</p>
        : <p className="timer" style={{ color: 'var(--bad)' }}>{qr.bank ? 'หมดเวลา' : 'QR หมดอายุ'} {qr.auto ? '· ถ้าโอนไปแล้ว เงินจะเข้ากระเป๋าเองเมื่อระบบเห็นเงินเข้า' : sLeft > 0 && slip ? `· โอนแล้วอัปสลิปได้อีก ${Math.ceil(sLeft / 60_000)} นาที` : ''} <button type="button" className="btn ghost sm" onClick={onRenew}>{qr.bank ? 'เริ่มใหม่' : 'สร้าง QR ใหม่'}</button></p>}
      {qr.auto && sLeft > 0 && <div className="auto-wait"><span className="live-dot" />โอนแล้วรอสักครู่ ระบบตรวจเงินเข้าให้เอง ไม่ต้องกดอะไร</div>}
      {!qr.auto && !slip && <p className="muted" style={{ textAlign: 'center' }}>โอนแล้วส่งสลิปให้ร้านทาง LINE ร้านจะเติมเงินให้</p>}
      {slip && <>
      {qr.auto && <p className="muted" style={{ textAlign: 'center', fontSize: 13, margin: '14px 0 6px' }}>ผ่านไป 2–3 นาทีแล้วยังไม่เข้า? อัปสลิปได้</p>}
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { setFile(e.target.files?.[0] ?? null); setErr(''); }} />
      <button type="button" className="drop" onClick={() => ref.current?.click()} style={{ width: '100%', font: 'inherit' }}>
        {file ? <><b>{file.name}</b><br /><span className="muted" style={{ fontSize: 13 }}>แตะเพื่อเปลี่ยนรูป</span></> : <><b>แตะเพื่อเลือกรูปสลิป</b><br /><span className="muted" style={{ fontSize: 13 }}>ระบบตรวจสลิปอัตโนมัติ ใช้รูปสลิปเต็มใบที่เห็น QR</span></>}
      </button>
      <button type="button" className="btn primary lg block" style={{ marginTop: 14 }} disabled={busy || sLeft <= 0} onClick={send}>{busy ? 'กำลังตรวจสลิป…' : file ? 'ยืนยันสลิป' : 'เลือกรูปสลิป'}</button>
      </>}
      {note && <p className="auto-wait" style={{ marginTop: 10 }} role="status">{note}</p>}
      {err && <p style={{ color: 'var(--bad)', marginTop: 10 }} role="alert">{err}</p>}
    </>
  );
}

/** มือถือ: สแกน QR บนจอตัวเองไม่ได้ → บันทึกรูป QR ไปเปิดในแอปธนาคาร (แชร์ลงคลังรูป / ดาวน์โหลด) */
function SaveQr({ svg, amount }: { svg: string; amount: number }) {
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const img = new Image();
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.includes('xmlns=') ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'))}`;
      await img.decode();
      const W = 720, pad = 60, cv = document.createElement('canvas');
      cv.width = W; cv.height = W + 130;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
      g.drawImage(img, pad, pad, W - pad * 2, W - pad * 2);
      g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 48px sans-serif';
      g.fillText(`฿${amount.toFixed(2)}`, W / 2, W + 40);
      g.font = '26px sans-serif'; g.fillStyle = '#555';
      g.fillText('PromptPay · โอนให้ตรงยอด', W / 2, W + 90);
      const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, 'image/png'));
      if (!blob) throw new Error('no blob');
      const file = new File([blob], `promptpay-${amount.toFixed(2)}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch { /* เปิดรูปไม่ได้ = ให้แคปหน้าจอแทน */ alert('บันทึกรูปไม่ได้ ลองแคปหน้าจอ QR แทนได้เลย'); }
    finally { setBusy(false); }
  }
  return (
    <div className="qr-save">
      <button type="button" className="btn soft block" disabled={busy} onClick={save}>{busy ? 'กำลังเตรียมรูป…' : 'บันทึกรูป QR'}</button>
      <small className="muted">จ่ายในมือถือเครื่องนี้: บันทึกรูป → เปิดแอปธนาคาร → สแกนจากรูปในเครื่อง</small>
    </div>
  );
}

/** บัญชีธนาคารของร้าน (ร้านเลือกรับเงินแบบเลขบัญชี): ชื่อธนาคาร · เลขบัญชี · ยอด กดคัดลอกได้ */
export function BankCard({ bank, amount, dim }: { bank: BankInfo; amount: number; dim?: boolean }) {
  const [copied, setCopied] = useState('');
  const acc = bank.account.length === 10 ? `${bank.account.slice(0, 3)}-${bank.account.slice(3, 4)}-${bank.account.slice(4, 9)}-${bank.account.slice(9)}` : bank.account;
  const copy = (k: string, v: string) => { navigator.clipboard?.writeText(v).then(() => { setCopied(k); setTimeout(() => setCopied(''), 1600); }).catch(() => {}); };
  return (
    <div className="qr bank-card" style={{ opacity: dim ? .35 : 1 }}>
      <div className="qr-head" style={{ display: 'flex', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
        <span aria-hidden style={{ display: 'grid', placeItems: 'center', width: 34, height: 34, borderRadius: 10, background: bank.color, color: '#fff', fontSize: 10.5, fontWeight: 800 }}>{bank.short}</span>
        <span>ธนาคาร{bank.name}</span>
      </div>
      <div style={{ display: 'grid', gap: 10, padding: '14px 4px 4px' }}>
        <button type="button" className="bank-row" onClick={() => copy('acc', bank.account)} style={row}>
          <small className="muted">เลขบัญชี</small><b className="num" style={{ fontSize: 22, letterSpacing: '.04em' }}>{acc}</b><span style={chip}>{copied === 'acc' ? 'คัดลอกแล้ว ✓' : 'คัดลอก'}</span></button>
        {bank.holder && <div style={{ ...row, cursor: 'default' }}><small className="muted">ชื่อบัญชี</small><b>{bank.holder}</b></div>}
        <button type="button" className="bank-row" onClick={() => copy('amt', amount.toFixed(2))} style={row}>
          <small className="muted">ยอดโอน</small><b className="qr-amt" style={{ margin: 0 }}>{baht(amount)}</b><span style={chip}>{copied === 'amt' ? 'คัดลอกแล้ว ✓' : 'คัดลอก'}</span></button>
      </div>
      <p className="muted" style={{ textAlign: 'center', fontSize: 13, margin: '8px 0 0' }}>เปิดแอปธนาคาร → โอนเงิน → วางเลขบัญชี → โอนแล้วอัปสลิปด้านล่าง</p>
    </div>
  );
}
const row: React.CSSProperties = { display: 'grid', justifyItems: 'center', gap: 2, padding: '10px 12px', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--surface)', font: 'inherit', color: 'inherit', cursor: 'pointer', width: '100%' };
const chip: React.CSSProperties = { fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 };
