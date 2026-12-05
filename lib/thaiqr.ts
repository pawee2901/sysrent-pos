/**
 * Thai QR Payment (EMVCo) — ใช้ทั้งหน้าตั้งค่า (อ่าน QR ที่ร้านอัป) และฝั่งเซิร์ฟเวอร์ (ใส่ยอดเงินลง QR ของร้าน)
 * ร้านเลือกได้ 2 แบบ เก็บในช่อง promptpay_id ช่องเดียว:
 *   - ตัวเลข: เบอร์ 10 หลัก / เลข 13 หลัก / e-Wallet 15 หลัก
 *   - QR Code: ข้อความในรูป QR (ขึ้นต้น 000201) เช่น QR พร้อมเพย์ของบัญชี · QR ร้านค้า (K SHOP / แม่มณี / ถุงเงิน)
 *   - บัญชีธนาคาร: bank:<รหัสธนาคาร>:<เลขบัญชี> → ลูกค้าเห็นชื่อธนาคาร + เลขบัญชี (กดคัดลอก) โอนแล้วอัปสลิป (ไม่มี QR)
 * ตอนลูกค้าจ่าย ระบบสร้าง QR ใหม่จากข้อความนั้น + ใส่ยอดเงิน → ลูกค้าสแกนแล้วยอดขึ้นเอง
 */
export type Tlv = { tag: string; value: string };

export const isQrPayload = (v: string | null | undefined) => !!v && /^0002\d{2}/.test(v) && v.length > 30;

/* ---------- บัญชีธนาคาร ---------- */
export const BANKS: { code: string; name: string; short: string; color: string }[] = [
  { code: 'kbank', name: 'กสิกรไทย', short: 'KBANK', color: '#138f2d' },
  { code: 'scb', name: 'ไทยพาณิชย์', short: 'SCB', color: '#4e2e7f' },
  { code: 'bbl', name: 'กรุงเทพ', short: 'BBL', color: '#1e4598' },
  { code: 'ktb', name: 'กรุงไทย', short: 'KTB', color: '#1ba5e1' },
  { code: 'bay', name: 'กรุงศรีอยุธยา', short: 'BAY', color: '#fec43b' },
  { code: 'ttb', name: 'ทหารไทยธนชาต', short: 'ttb', color: '#0050f0' },
  { code: 'gsb', name: 'ออมสิน', short: 'GSB', color: '#eb198d' },
  { code: 'baac', name: 'ธ.ก.ส.', short: 'BAAC', color: '#4b9b1d' },
  { code: 'ghb', name: 'อาคารสงเคราะห์', short: 'GHB', color: '#f57d23' },
  { code: 'uob', name: 'ยูโอบี', short: 'UOB', color: '#0b3979' },
  { code: 'cimb', name: 'ซีไอเอ็มบี ไทย', short: 'CIMB', color: '#7e2f36' },
  { code: 'kkp', name: 'เกียรตินาคินภัทร', short: 'KKP', color: '#635f98' },
  { code: 'lhb', name: 'แลนด์ แอนด์ เฮ้าส์', short: 'LH', color: '#6d6e71' },
  { code: 'tisco', name: 'ทิสโก้', short: 'TISCO', color: '#12549f' },
  { code: 'icbc', name: 'ไอซีบีซี (ไทย)', short: 'ICBC', color: '#c50f1c' },
  { code: 'ibank', name: 'อิสลามแห่งประเทศไทย', short: 'iBank', color: '#184615' },
];
export type BankAcc = { code: string; name: string; short: string; color: string; account: string };
export const isBankTarget = (v: string | null | undefined) => !!v && v.startsWith('bank:');
export const bankTarget = (code: string, account: string) => `bank:${code}:${account.replace(/\D/g, '')}`;
export function parseBank(v: string): BankAcc | null {
  const m = v.match(/^bank:([a-z]+):(\d{10,15})$/);
  const b = m && BANKS.find((x) => x.code === m[1]);
  return b ? { ...b, account: m![2] } : null;
}
/** 123-4-56789-0 (แบบที่ธนาคารส่วนใหญ่ใช้กับเลข 10 หลัก) */
export const fmtAccount = (a: string) => (a.length === 10 ? `${a.slice(0, 3)}-${a.slice(3, 4)}-${a.slice(4, 9)}-${a.slice(9)}` : a);

export function parseTlv(s: string): Tlv[] | null {
  const out: Tlv[] = [];
  let i = 0;
  while (i < s.length) {
    const tag = s.slice(i, i + 2), len = Number(s.slice(i + 2, i + 4));
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || i + 4 + len > s.length) return null;
    out.push({ tag, value: s.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }
  return out;
}

const f = (tag: string, value: string) => tag + String(value.length).padStart(2, '0') + value;

/** CRC-16/CCITT-FALSE ตามที่ EMVCo กำหนด */
export function crc16(s: string) {
  let crc = 0xffff;
  for (let i = 0; i < s.length; i++) {
    crc ^= s.charCodeAt(i) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export type QrInfo = { kind: 'promptpay' | 'merchant'; id: string; label: string; name: string };

/** ตรวจ QR ที่ร้านอัป: ต้องเป็น Thai QR (พร้อมเพย์ / ร้านค้า) สกุลบาท CRC ถูก · คืนรายละเอียดไว้โชว์ หรือ error */
export function readThaiQr(payload: string): QrInfo | { error: string } {
  const p = payload.trim();
  if (!isQrPayload(p) || p.length > 512) return { error: 'ไม่ใช่ QR รับเงิน (Thai QR / พร้อมเพย์)' };
  const tl = parseTlv(p);
  if (!tl) return { error: 'อ่านข้อมูลใน QR ไม่ครบ' };
  const crc = tl.find((t) => t.tag === '63');
  if (!crc || crc16(p.slice(0, p.length - 4)) !== crc.value.toUpperCase()) return { error: 'QR เสียหรือไม่ครบ (ตรวจ CRC ไม่ผ่าน) ลองอัปรูปที่ชัดกว่านี้' };
  const cur = tl.find((t) => t.tag === '53')?.value;
  if (cur && cur !== '764') return { error: 'QR นี้ไม่ใช่สกุลเงินบาท' };
  const name = tl.find((t) => t.tag === '59')?.value ?? '';
  const pp = tl.find((t) => t.tag === '29');
  if (pp) {
    const sub = parseTlv(pp.value) ?? [];
    const v = sub.find((t) => ['01', '02', '03', '04'].includes(t.tag));
    if (v) {
      const id = v.tag === '01' ? '0' + v.value.replace(/^0*66/, '') : v.value;
      const label = v.tag === '01' ? `พร้อมเพย์เบอร์ ${id.slice(0, 3)}-xxx-${id.slice(-4)}` : v.tag === '02' ? `พร้อมเพย์เลขบัตร x-xxxx-xxxxx-${id.slice(-3, -1)}-${id.slice(-1)}` : `พร้อมเพย์ / e-Wallet ...${id.slice(-4)}`;
      return { kind: 'promptpay', id, label, name };
    }
  }
  const bill = tl.find((t) => t.tag === '30');
  if (bill) {
    const sub = parseTlv(bill.value) ?? [];
    const biller = sub.find((t) => t.tag === '01')?.value ?? '';
    return { kind: 'merchant', id: biller, label: `QR ร้านค้า${name ? ` ${name}` : ''}${biller ? ` (รหัสร้าน ...${biller.slice(-4)})` : ''}`, name };
  }
  return { error: 'QR นี้ไม่ใช่ QR พร้อมเพย์ / QR ร้านค้าของธนาคารไทย' };
}

/** QR ของร้าน + ยอดเงิน: ตั้งเป็น QR ใช้ครั้งเดียว (01=12) ใส่ยอด (54) แล้วคำนวณ CRC ใหม่ */
export function payloadWithAmount(payload: string, amount: number): string {
  const tl = parseTlv(payload.trim());
  if (!tl) throw new Error('QR ของร้านไม่ถูกต้อง');
  const m = new Map(tl.filter((t) => t.tag !== '63').map((t) => [t.tag, t.value]));
  m.set('01', '12');
  m.set('54', amount.toFixed(2));
  const body = [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([t, v]) => f(t, v)).join('') + '6304';
  return body + crc16(body);
}

/** เลขพร้อมเพย์ที่ใช้เทียบกับสลิป (โหมดตัวเลข = เลขนั้น · โหมด QR = เลขที่อยู่ใน QR · QR ร้านค้า = รหัสร้าน) */
export function payIdOf(v: string): string {
  if (isBankTarget(v)) return parseBank(v)?.account ?? '';
  if (!isQrPayload(v)) return v.replace(/\D/g, '');
  const r = readThaiQr(v);
  return 'error' in r ? '' : r.id.replace(/\D/g, '');
}

/** ตรวจค่าที่ร้านตั้ง (ทั้ง 3 แบบ) · null = ใช้ได้ */
export function payTargetError(v: string): string | null {
  if (!v) return null;
  if (isBankTarget(v)) return parseBank(v) ? null : 'เลือกธนาคาร และใส่เลขบัญชี 10–15 หลัก';
  if (isQrPayload(v)) { const r = readThaiQr(v); return 'error' in r ? r.error : null; }
  if (/^\d{10}$/.test(v) && !v.startsWith('0')) return 'เบอร์พร้อมเพย์ต้องขึ้นต้นด้วย 0 · ถ้าเป็นเลขบัญชีธนาคาร ให้เลือกแบบ "บัญชีธนาคาร"';
  return /^(\d{10}|\d{13}|\d{15})$/.test(v) ? null : 'พร้อมเพย์ต้องเป็นเบอร์ 10 หลัก, เลข 13 หลัก หรือ e-Wallet 15 หลัก';
}
