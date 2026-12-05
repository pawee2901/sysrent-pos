'use client';
import { useRef, useState } from 'react';
import { BANKS, bankTarget, isBankTarget, isQrPayload, parseBank, payTargetError, readThaiQr } from '@/lib/thaiqr';
import { api } from '@/components/Cart';
import { BankCard } from '@/components/PromptPay';

type Mode = 'num' | 'qr' | 'bank';
const modeOf = (v: string): Mode => (isBankTarget(v) ? 'bank' : isQrPayload(v) ? 'qr' : 'num');

/** ช่องรับเงิน: ร้านเลือกใส่เป็นตัวเลขพร้อมเพย์ หรืออัปรูป QR (อ่าน QR ในเครื่อง ส่งไปแค่ข้อความใน QR) */
export function PayTarget({ value, onChange, holder }: { value: string; onChange: (v: string) => void; holder: string }) {
  const [mode, setMode] = useState<Mode>(modeOf(value));
  const bank = parseBank(value);
  const [bankCode, setBankCode] = useState(bank?.code ?? '');
  const [acc, setAcc] = useState(bank?.account ?? '');
  const setBank = (code: string, a: string) => { setBankCode(code); setAcc(a); onChange(code && a ? bankTarget(code, a) : ''); };
  const numErr = mode === 'num' && value.length >= 10 ? payTargetError(value) : null;
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const info = isQrPayload(value) ? readThaiQr(value) : null;

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(''); setBusy(true);
    try {
      const url = URL.createObjectURL(file);
      const img = new Image(); img.src = url; await img.decode();
      const { default: jsQR } = await import('jsqr');
      // ลองหลายขนาด (รูปแคปจากแอปธนาคารใหญ่ / เล็กต่างกัน)
      let text = '';
      for (const max of [1000, 1600, 700, 2400]) {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        const g = cv.getContext('2d', { willReadFrequently: true })!;
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height);
        const r = jsQR(g.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'attemptBoth' });
        if (r?.data) { text = r.data; break; }
      }
      if (!text) { setErr('หา QR ในรูปไม่เจอ ลองครอปให้เห็น QR ชัดๆ เต็มรูป'); URL.revokeObjectURL(url); return; }
      const r = readThaiQr(text);
      if ('error' in r) { setErr(r.error); URL.revokeObjectURL(url); return; }
      setPreview(url);
      onChange(text.trim());
    } catch { setErr('เปิดรูปนี้ไม่ได้ ลองใช้ไฟล์ JPG / PNG'); }
    finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  }

  function switchTo(m: Mode) {
    setMode(m); setErr('');
    // เปลี่ยนแบบ = ล้างค่าของแบบเดิม (ต้องกดบันทึกถึงจะมีผล) · แบบธนาคารใช้ค่าที่เลือกค้างไว้
    if (m === modeOf(value)) return;
    onChange(m === 'bank' && bankCode && acc ? bankTarget(bankCode, acc) : '');
  }

  return (
    <div className="field"><span>รับเงินผ่าน</span>
      <div className="seg" style={{ alignSelf: 'start' }}>
        <button type="button" className={mode === 'num' ? 'on' : ''} onClick={() => switchTo('num')}>เลขพร้อมเพย์</button>
        <button type="button" className={mode === 'qr' ? 'on' : ''} onClick={() => switchTo('qr')}>อัปรูป QR Code</button>
        <button type="button" className={mode === 'bank' ? 'on' : ''} onClick={() => switchTo('bank')}>บัญชีธนาคาร</button>
      </div>
      {mode === 'num' ? <>
          <input className="input" inputMode="numeric" value={modeOf(value) === 'num' ? value : ''} maxLength={15} placeholder="เบอร์ 10 หลัก / เลขบัตร 13 หลัก / e-Wallet 15 หลัก" aria-label="เลขพร้อมเพย์" onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
          {numErr && <small style={{ color: 'var(--bad)' }} role="alert">{numErr}</small>}</>
        : mode === 'bank' ? <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(118px, 1fr))', gap: 6 }}>{BANKS.map((b) => (
              <button key={b.code} type="button" aria-pressed={bankCode === b.code} onClick={() => setBank(b.code, acc)}
                style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', borderRadius: 10, border: `1.5px solid ${bankCode === b.code ? 'var(--accent)' : 'var(--line)'}`, background: bankCode === b.code ? 'var(--accent-soft)' : 'var(--surface)', font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
                <span aria-hidden style={{ flex: 'none', display: 'grid', placeItems: 'center', width: 28, height: 28, borderRadius: 8, background: b.color, color: '#fff', fontSize: 9, fontWeight: 800 }}>{b.short}</span>
                <span style={{ fontSize: 12.5, lineHeight: 1.25 }}>{b.name}</span></button>))}</div>
            <input className="input" inputMode="numeric" value={acc} maxLength={15} placeholder="เลขบัญชี (ตัวเลขล้วน 10–15 หลัก)" aria-label="เลขบัญชีธนาคาร" onChange={(e) => setBank(bankCode, e.target.value.replace(/\D/g, ''))} />
            {!bankCode && acc && <small style={{ color: 'var(--bad)' }}>เลือกธนาคารด้วย</small>}
            <small className="faint" style={{ fontSize: 12, lineHeight: 1.6 }}>ลูกค้าจะเห็นชื่อธนาคาร เลขบัญชี ชื่อบัญชี และยอด (กดคัดลอกได้) แล้วโอนเองในแอป · <b>ไม่มี QR</b> · โอนแล้วอัปสลิป ระบบตรวจว่าโอนเข้าเลขบัญชีนี้จริง · ถ้าบัญชีผูกพร้อมเพย์ไว้ แนะนำแบบ &quot;เลขพร้อมเพย์&quot; หรือ &quot;อัปรูป QR&quot; ลูกค้าสแกนจ่ายง่ายกว่า</small>
          </div>
        : <div style={{ display: 'grid', gap: 8 }}>
            <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
              {preview && <img src={preview} alt="" style={{ width: 72, height: 72, objectFit: 'contain', borderRadius: 10, border: '1px solid var(--line)', background: '#fff' }} />}
              <div style={{ flex: 1, minWidth: 180, display: 'grid', gap: 4 }}>
                {info && !('error' in info) ? <><b style={{ color: 'var(--ok)' }}>✓ อ่าน QR ได้แล้ว</b><span style={{ fontSize: 13.5 }}>{info.label}{info.name && info.kind === 'promptpay' ? ` · ${info.name}` : ''}</span></>
                  : <span className="muted" style={{ fontSize: 13.5 }}>ยังไม่ได้อัป QR</span>}
              </div>
              <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'กำลังอ่าน QR…' : info ? 'เปลี่ยนรูป QR' : 'เลือกรูป QR'}</button>
            </div>
            <small className="faint" style={{ fontSize: 12, lineHeight: 1.6 }}>ใช้ได้ทั้ง QR พร้อมเพย์จากแอปธนาคาร และ QR ร้านค้า (K SHOP · แม่มณี · ถุงเงิน ฯลฯ) · ตอนลูกค้าจ่าย ระบบสร้าง QR ใหม่ที่<b>ใส่ยอดเงินให้เอง</b> ลูกค้าไม่ต้องพิมพ์ยอด · รูปไม่ถูกส่งขึ้นเซิร์ฟเวอร์ ส่งแค่ข้อมูลใน QR</small>
          </div>}
      {err && <small style={{ color: 'var(--bad)' }} role="alert">{err}</small>}
      {mode === 'bank' ? (bank && <div style={{ display: 'grid', gap: 6 }}><small className="muted" style={{ fontSize: 12.5 }}>👀 ตัวอย่างที่ลูกค้าจะเห็นตอนจ่าย (ยอดตัวอย่าง ฿100)</small><div style={{ maxWidth: 380 }}><BankCard bank={{ ...bank, holder: holder.split(',')[0]?.trim() ?? '' }} amount={100} /></div></div>) : <PayTest target={value} />}
    </div>
  );
}

/** ทดลอง QR: สร้าง QR แบบที่ลูกค้าจะเห็น (ยังไม่บันทึกก็ลองได้) ให้แอดมินสแกนเช็กชื่อบัญชีกับยอดก่อนเปิดใช้ */
function PayTest({ target }: { target: string }) {
  const [amt, setAmt] = useState('1');
  const [svg, setSvg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shown, setShown] = useState('');
  const ready = isQrPayload(target) ? !('error' in readThaiQr(target)) : /^(\d{10}|\d{13}|\d{15})$/.test(target);
  const stale = !!svg && shown !== `${target}|${amt}`;

  async function run() {
    const amount = Number(amt);
    if (!(amount >= 1)) { setErr('ใส่ยอดทดลองอย่างน้อย 1 บาท'); return; }
    setBusy(true); setErr('');
    const r = await api<{ svg: string }>('/api/admin/pay-test', { target, amount });
    setBusy(false);
    if (!r.ok) { setErr(r.error); setSvg(''); return; }
    setSvg(r.data.svg); setShown(`${target}|${amt}`);
  }

  return (
    <div style={{ marginTop: 6, padding: 12, borderRadius: 12, border: '1px dashed var(--line)', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>🧪 ทดลอง QR ก่อนให้ลูกค้าใช้</b>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="muted" style={{ fontSize: 13 }}>ยอด ฿</span>
          <input className="input" inputMode="decimal" value={amt} aria-label="ยอดทดลอง" style={{ width: 90 }} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} />
          <button type="button" className="btn sm primary" disabled={busy || !ready} onClick={run}>{busy ? 'กำลังสร้าง…' : svg ? 'สร้างใหม่' : 'สร้าง QR ทดลอง'}</button>
        </span>
      </div>
      {!ready && <small className="muted" style={{ fontSize: 12.5 }}>ใส่เลขพร้อมเพย์ หรืออัปรูป QR ด้านบนก่อน</small>}
      {svg && (
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', opacity: stale ? 0.4 : 1 }}>
          <div style={{ width: 170, padding: 8, background: '#fff', borderRadius: 10, border: '1px solid var(--line)' }} dangerouslySetInnerHTML={{ __html: svg }} />
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8, flex: 1, minWidth: 200 }}>
            <li>เปิดแอปธนาคาร แล้วสแกน QR นี้</li>
            <li>เช็กว่า<b>ชื่อผู้รับเป็นบัญชีร้าน</b> และ<b>ยอดขึ้น ฿{Number(amt).toFixed(2)}</b> เอง</li>
            <li>ถูกต้องแล้วกดยกเลิกในแอปได้เลย (หรือโอนจริงเพื่อลองให้ครบ เงินเข้าบัญชีร้านเอง)</li>
            <li>อย่าลืมกด <b>บันทึก</b> ด้านบน</li>
          </ol>
        </div>
      )}
      {stale && <small className="muted" style={{ fontSize: 12.5 }}>เปลี่ยนเลข / QR / ยอดแล้ว กด &quot;สร้างใหม่&quot; เพื่อดู QR ล่าสุด</small>}
      {err && <small style={{ color: 'var(--bad)' }} role="alert">{err}</small>}
    </div>
  );
}
