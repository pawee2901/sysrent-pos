import 'server-only';
import { isQrPayload, isBankTarget, payloadWithAmount, crc16 } from '@/lib/thaiqr';

/**
 * สร้างข้อความ QR พร้อมเพย์ (มาตรฐาน EMVCo / Thai QR Payment) พร้อมจำนวนเงิน
 * รองรับ: เบอร์มือถือ 10 หลัก, เลขบัตรประชาชน/เลขผู้เสียภาษี 13 หลัก, e-Wallet ID 15 หลัก
 * สแกนจ่ายได้จากแอปธนาคารทุกธนาคาร ไม่ต้องให้ลูกค้าเลือกธนาคาร
 */
export function promptPayPayload(id: string, amount: number): string {
  if (isBankTarget(id)) throw new Error('บัญชีธนาคาร: ไม่มี QR');
  if (isQrPayload(id)) return payloadWithAmount(id, amount); // ร้านอัป QR ไว้ = ใช้ QR นั้น + ใส่ยอด
  const target = id.replace(/\D/g, '');
  let acc: string;
  if (target.length === 10) acc = f('01', ('0066' + target.slice(1)).padStart(13, '0')); // เบอร์มือถือ
  else if (target.length === 13) acc = f('02', target);                                 // บัตรประชาชน / Tax ID
  else if (target.length === 15) acc = f('03', target);                                 // e-Wallet
  else throw new Error('เลขพร้อมเพย์ต้องเป็นเบอร์มือถือ 10 หลัก, เลข 13 หลัก หรือ e-Wallet 15 หลัก');

  const body =
    f('00', '01') +
    f('01', '12') +                                   // 12 = QR ใช้ครั้งเดียวแบบมีจำนวนเงิน
    f('29', f('00', 'A000000677010111') + acc) +
    f('58', 'TH') +
    f('53', '764') +                                  // THB
    f('54', amount.toFixed(2)) +
    '6304';
  return body + crc16(body);
}

function f(tag: string, value: string) {
  return tag + String(value.length).padStart(2, '0') + value;
}

/** รูป QR (PNG) สำหรับส่งเข้าแชท LINE (ต่อเมล) */
export async function promptPayQrPng(id: string, amount: number): Promise<Buffer> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toBuffer(promptPayPayload(id, amount), { type: 'png', width: 720, margin: 3, errorCorrectionLevel: 'M' });
}

/** รูป QR (SVG) ของร้าน — เลขพร้อมเพย์ของร้านนั้น (ไม่ใช่ของ SysRent) */
export async function promptPayQrSvg(id: string, amount: number): Promise<string> {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toString(promptPayPayload(id, amount), { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } });
}
