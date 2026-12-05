'use client';
import { useRef, useState } from 'react';
import { isQrPayload, readThaiQr } from '@/lib/thaiqr';

/** ช่องรับเงิน: ร้านเลือกใส่เป็นตัวเลขพร้อมเพย์ หรืออัปรูป QR (อ่าน QR ในเครื่อง ส่งไปแค่ข้อความใน QR) */
export function PayTarget({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [mode, setMode] = useState<'num' | 'qr'>(isQrPayload(value) ? 'qr' : 'num');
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

  function switchTo(m: 'num' | 'qr') {
    setMode(m); setErr('');
    // เปลี่ยนแบบ = ล้างค่าของอีกแบบ (ต้องกดบันทึกถึงจะมีผล)
    if (m === 'num' && isQrPayload(value)) onChange('');
    if (m === 'qr' && !isQrPayload(value)) onChange('');
  }

  return (
    <div className="field"><span>รับเงินผ่าน</span>
      <div className="seg" style={{ alignSelf: 'start' }}>
        <button type="button" className={mode === 'num' ? 'on' : ''} onClick={() => switchTo('num')}>เลขพร้อมเพย์</button>
        <button type="button" className={mode === 'qr' ? 'on' : ''} onClick={() => switchTo('qr')}>อัปรูป QR Code</button>
      </div>
      {mode === 'num'
        ? <input className="input" inputMode="numeric" value={isQrPayload(value) ? '' : value} maxLength={15} placeholder="เบอร์ 10 หลัก / เลขบัตร 13 หลัก / e-Wallet 15 หลัก" aria-label="เลขพร้อมเพย์" onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))} />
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
    </div>
  );
}
