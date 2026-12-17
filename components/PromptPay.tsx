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

  // แนบสลิปปุ๊บตรวจทันที ไม่ต้องกดยืนยันอีกรอบ · ผ่านแล้วเงินเข้ากระเป๋าเลย
  async function send(f?: File) {
    if (!f || busy || done.current) return;
    setFile(f); setBusy(true); setErr(''); setNote('');
    const fd = new FormData(); fd.append('slip', f);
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
      <SlipDrop busy={busy} again={!!file && !!err} disabled={sLeft <= 0} onFile={send} />
      </>}
      {note && <p className="auto-wait" style={{ marginTop: 10 }} role="status">{note}</p>}
      {err && <p style={{ color: 'var(--bad)', marginTop: 10 }} role="alert">{err}</p>}
    </>
  );
}

/** ช่องแนบสลิป: เลือกรูปแล้วส่งตรวจทันที */
export function SlipDrop({ busy, again, disabled, onFile }: { busy: boolean; again: boolean; disabled?: boolean; onFile: (f?: File) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; onFile(f); }} />
      <button type="button" className="drop" onClick={() => ref.current?.click()} disabled={busy || disabled} style={{ width: '100%', font: 'inherit' }}>
        {busy ? <><b>กำลังตรวจสลิป…</b><br /><span className="muted" style={{ fontSize: 13 }}>ผ่านแล้วเงินเข้ากระเป๋าทันที</span></>
          : <><b>{again ? 'แตะเพื่อแนบสลิปใหม่' : 'แตะเพื่อแนบสลิป'}</b><br /><span className="muted" style={{ fontSize: 13 }}>ใช้รูปเต็มใบที่เห็น QR ระบบตรวจให้ทันที</span></>}
      </button>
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

/** เลขบัญชีแบบอ่านง่าย: 10 หลัก = 123-4-56789-0 · ยาวกว่านั้น (ออมสิน / ธ.ก.ส.) = เว้นทุก 4 หลัก · ตอนคัดลอกได้เลขล้วน */
const showAccount = (a: string) => a.length === 10 ? `${a.slice(0, 3)}-${a.slice(3, 4)}-${a.slice(4, 9)}-${a.slice(9)}` : a.replace(/(\d{4})(?=\d)/g, '$1 ');

/** บัญชีธนาคารของร้าน (ร้านเลือกรับเงินแบบเลขบัญชี): ชื่อธนาคาร · เลขบัญชี · ยอด กดคัดลอกได้ · ไม่ส่ง amount = โอนเท่าไหร่ก็ได้ */
export function BankCard({ bank, amount, dim }: { bank: BankInfo; amount?: number; dim?: boolean }) {
  const [copied, setCopied] = useState('');
  const copy = (k: string, v: string) => { navigator.clipboard?.writeText(v).then(() => { setCopied(k); setTimeout(() => setCopied(''), 1600); }).catch(() => {}); };
  const chip = (k: string) => <span className={`bank-copy${copied === k ? ' ok' : ''}`}>{copied === k ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>;
  return (
    <div className="bank-card" style={{ ['--bank' as string]: bank.color, opacity: dim ? .35 : 1 }}>
      <div className="bank-head">
        <img src={`/banks/${bank.code}.png`} alt="" width={44} height={44} />
        <div><b>ธนาคาร{bank.name}</b>{bank.holder && <small>{bank.holder}</small>}</div>
      </div>
      <button type="button" className="bank-row" onClick={() => copy('acc', bank.account)}>
        <span><small>เลขบัญชี</small><b className="num">{showAccount(bank.account)}</b></span>{chip('acc')}</button>
      {amount !== undefined && <button type="button" className="bank-row" onClick={() => copy('amt', amount.toFixed(2))}>
        <span><small>ยอดโอน</small><b className="num bank-amt">{baht(amount)}</b></span>{chip('amt')}</button>}
    </div>
  );
}
