'use client';
import { useRef, useState } from 'react';
import { BANKS, bankTarget, isBankTarget, isQrPayload, parseBank, payTargetError, readThaiQr } from '@/lib/thaiqr';
import { api } from '@/components/Cart';
import { BankCard } from '@/components/PromptPay';

type Mode = 'qr' | 'bank';

/**
 * ช่องรับเงิน 2 แบบ:
 *  - QR พร้อมเพย์: พิมพ์เลขพร้อมเพย์ หรืออัปรูป QR (อ่าน QR ในเครื่อง ส่งไปแค่ข้อความใน QR) — ลูกค้าสแกนจ่าย ยอดขึ้นเอง
 *  - บัญชีธนาคาร: เลือกธนาคาร + เลขบัญชี — ลูกค้าโอนตามเลขบัญชีแล้วอัปสลิป
 * กล่องทดลองด้านล่างใช้ได้ทุกแบบ (ยังไม่บันทึกก็ลองได้)
 */
export function PayTarget({ value, onChange, holder }: { value: string; onChange: (v: string) => void; holder: string }) {
  const [mode, setMode] = useState<Mode>(isBankTarget(value) ? 'bank' : 'qr');
  const bank = parseBank(value);
  const [bankCode, setBankCode] = useState(bank?.code ?? '');
  const [acc, setAcc] = useState(bank?.account ?? '');
  const [num, setNum] = useState(!isBankTarget(value) && !isQrPayload(value) ? value : '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  const info = isQrPayload(value) ? readThaiQr(value) : null;
  const numErr = mode === 'qr' && !isQrPayload(value) && value.length >= 10 ? payTargetError(value) : null;

  const setBank = (code: string, a: string) => { setBankCode(code); setAcc(a); onChange(code && a ? bankTarget(code, a) : ''); };
  const typeNum = (v: string) => { setNum(v); setPreview(''); onChange(v); };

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
    // เปลี่ยนแบบ = ใช้ค่าที่กรอกค้างไว้ของแบบนั้น (ต้องกดบันทึกถึงจะมีผล)
    if (m === 'bank') onChange(bankCode && acc ? bankTarget(bankCode, acc) : '');
    else onChange(num);
  }

  return (
    <div className="field"><span>รับเงินผ่าน</span>
      <div className="seg" style={{ alignSelf: 'start' }}>
        <button type="button" className={mode === 'qr' ? 'on' : ''} onClick={() => switchTo('qr')}>QR พร้อมเพย์</button>
        <button type="button" className={mode === 'bank' ? 'on' : ''} onClick={() => switchTo('bank')}>บัญชีธนาคาร</button>
      </div>

      {mode === 'qr' ? <div style={{ display: 'grid', gap: 8 }}>
          <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
          {info && !('error' in info) ? (
            // ใช้รูป QR อยู่
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', padding: 10, borderRadius: 12, border: '1px solid var(--line)' }}>
              {preview && <img src={preview} alt="" style={{ width: 64, height: 64, objectFit: 'contain', borderRadius: 8, border: '1px solid var(--line)', background: '#fff' }} />}
              <div style={{ flex: 1, minWidth: 180, display: 'grid', gap: 2 }}>
                <b style={{ color: 'var(--ok)' }}>✓ ใช้รูป QR ที่อัปไว้</b>
                <span style={{ fontSize: 13.5 }}>{info.label}{info.name && info.kind === 'promptpay' ? ` · ${info.name}` : ''}</span>
              </div>
              <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'กำลังอ่าน…' : 'เปลี่ยนรูป'}</button>
              <button type="button" className="btn sm ghost" onClick={() => typeNum('')}>ใช้เลขพร้อมเพย์แทน</button>
            </div>
          ) : <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input className="input" style={{ flex: 1, minWidth: 220 }} inputMode="numeric" value={num} maxLength={15} placeholder="เลขพร้อมเพย์: เบอร์ 10 หลัก / เลขบัตร 13 หลัก / e-Wallet 15 หลัก" aria-label="เลขพร้อมเพย์" onChange={(e) => typeNum(e.target.value.replace(/\D/g, ''))} />
              <span className="muted" style={{ fontSize: 13 }}>หรือ</span>
              <button type="button" className="btn sm" disabled={busy} onClick={() => ref.current?.click()}>{busy ? 'กำลังอ่าน QR…' : '📷 อัปรูป QR'}</button>
            </div>
            {numErr && <small style={{ color: 'var(--bad)' }} role="alert">{numErr}</small>}
          </>}
          <small className="faint" style={{ fontSize: 12, lineHeight: 1.6 }}>พิมพ์เลขพร้อมเพย์ หรืออัปรูป QR พร้อมเพย์ / QR ร้านค้า (K SHOP · แม่มณี · ถุงเงิน ฯลฯ) อย่างใดอย่างหนึ่ง · ตอนลูกค้าจ่าย ระบบสร้าง QR ที่<b>ใส่ยอดเงินให้เอง</b> · รูปไม่ถูกส่งขึ้นเซิร์ฟเวอร์ ส่งแค่ข้อมูลใน QR</small>
        </div>
        : <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 6 }}>{BANKS.map((b) => (
            <button key={b.code} type="button" aria-pressed={bankCode === b.code} onClick={() => setBank(b.code, acc)}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 9px', borderRadius: 10, border: `1.5px solid ${bankCode === b.code ? 'var(--accent)' : 'var(--line)'}`, background: bankCode === b.code ? 'var(--accent-soft)' : 'var(--surface)', font: 'inherit', color: 'inherit', cursor: 'pointer', textAlign: 'left' }}>
              <img src={`/banks/${b.code}.png`} alt="" width={30} height={30} style={{ flex: 'none', borderRadius: '50%' }} />
              <span style={{ fontSize: 12.5, lineHeight: 1.25 }}>{b.name}</span></button>))}</div>
          <input className="input" inputMode="numeric" value={acc} maxLength={15} placeholder="เลขบัญชี (ตัวเลขล้วน 10–15 หลัก)" aria-label="เลขบัญชีธนาคาร" onChange={(e) => setBank(bankCode, e.target.value.replace(/\D/g, ''))} />
          {!bankCode && acc && <small style={{ color: 'var(--bad)' }}>เลือกธนาคารด้วย</small>}
          <small className="faint" style={{ fontSize: 12, lineHeight: 1.6 }}>ลูกค้าเห็นธนาคาร เลขบัญชี ชื่อบัญชี และยอด (กดคัดลอกได้) แล้วโอนเองในแอป · <b>ไม่มี QR</b> · โอนแล้วอัปสลิป ระบบตรวจว่าเข้าเลขบัญชีนี้จริง · ถ้าบัญชีผูกพร้อมเพย์ไว้ แนะนำแบบ QR พร้อมเพย์ ลูกค้าจ่ายง่ายกว่า</small>
        </div>}

      {err && <small style={{ color: 'var(--bad)' }} role="alert">{err}</small>}
      <PayTest target={value} holder={holder} />
    </div>
  );
}

/** ทดลองก่อนให้ลูกค้าใช้ (ทุกแบบ ยังไม่บันทึกก็ลองได้): QR = สร้าง QR จริงไว้สแกนเช็ก · บัญชีธนาคาร = การ์ดที่ลูกค้าจะเห็น */
function PayTest({ target, holder }: { target: string; holder: string }) {
  const [amt, setAmt] = useState('1');
  const [svg, setSvg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [shown, setShown] = useState('');
  const bank = parseBank(target);
  const ready = !!target && !payTargetError(target);
  const key = `${target}|${amt}`;
  const done = shown === key, stale = !!shown && !done;

  async function run() {
    const amount = Number(amt);
    if (!(amount >= 1)) { setErr('ใส่ยอดทดลองอย่างน้อย 1 บาท'); return; }
    setErr('');
    if (bank) { setSvg(''); setShown(key); return; }
    setBusy(true);
    const r = await api<{ svg: string }>('/api/admin/pay-test', { target, amount });
    setBusy(false);
    if (!r.ok) { setErr(r.error); setSvg(''); setShown(''); return; }
    setSvg(r.data.svg); setShown(key);
  }

  const hint = !target ? 'กรอกช่องทางรับเงินด้านบนก่อน (เลขพร้อมเพย์ · รูป QR · หรือบัญชีธนาคาร)' : payTargetError(target);
  return (
    <div style={{ marginTop: 6, padding: 12, borderRadius: 12, border: '1px dashed var(--line)', display: 'grid', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 14 }}>🧪 ทดลองก่อนให้ลูกค้าใช้</b>
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="muted" style={{ fontSize: 13 }}>ยอด ฿</span>
          <input className="input" inputMode="decimal" value={amt} aria-label="ยอดทดลอง" style={{ width: 90 }} onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ''))} />
          <button type="button" className="btn sm primary" disabled={busy || !ready} onClick={run}>{busy ? 'กำลังสร้าง…' : shown ? 'ทดลองใหม่' : bank ? 'ดูที่ลูกค้าจะเห็น' : 'สร้าง QR ทดลอง'}</button>
        </span>
      </div>
      {!ready && <small className="muted" style={{ fontSize: 12.5 }}>{hint}</small>}
      {shown && (bank ? (
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', opacity: stale ? 0.4 : 1 }}>
          <div style={{ width: 340, maxWidth: '100%' }}><BankCard bank={{ ...bank, holder: holder.split(',')[0]?.trim() ?? '' }} amount={Number(amt) || 1} /></div>
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8, flex: 1, minWidth: 200 }}>
            <li>นี่คือหน้าที่ลูกค้าเห็นตอนจ่าย</li>
            <li>เช็ก<b>ธนาคาร · เลขบัญชี · ชื่อบัญชี</b> ให้ถูก (ชื่อมาจากช่อง &quot;ชื่อบัญชีตามสลิป&quot;)</li>
            <li>ลองโอนจริงจากแอปธนาคารด้วยเลขนี้ ดูว่าชื่อผู้รับตรงกับบัญชีร้าน แล้วกดยกเลิกได้</li>
            <li>อย่าลืมกด <b>บันทึก</b> ด้านบน</li>
          </ol>
        </div>
      ) : svg && (
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', opacity: stale ? 0.4 : 1 }}>
          <div style={{ width: 170, padding: 8, background: '#fff', borderRadius: 10, border: '1px solid var(--line)' }} dangerouslySetInnerHTML={{ __html: svg }} />
          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13.5, lineHeight: 1.8, flex: 1, minWidth: 200 }}>
            <li>เปิดแอปธนาคาร แล้วสแกน QR นี้</li>
            <li>เช็กว่า<b>ชื่อผู้รับเป็นบัญชีร้าน</b> และ<b>ยอดขึ้น ฿{(Number(amt) || 1).toFixed(2)}</b> เอง</li>
            <li>ถูกต้องแล้วกดยกเลิกในแอปได้เลย (หรือโอนจริงเพื่อลองให้ครบ เงินเข้าบัญชีร้านเอง)</li>
            <li>อย่าลืมกด <b>บันทึก</b> ด้านบน</li>
          </ol>
        </div>
      ))}
      {stale && <small className="muted" style={{ fontSize: 12.5 }}>เปลี่ยนข้อมูล / ยอดแล้ว กด &quot;ทดลองใหม่&quot; เพื่อดูอันล่าสุด</small>}
      {err && <small style={{ color: 'var(--bad)' }} role="alert">{err}</small>}
    </div>
  );
}
