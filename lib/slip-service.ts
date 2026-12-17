import 'server-only';
import { checkSlip as checkSlipOk, slipOkConfigured, type SlipResult } from '@/lib/slipok';
import { checkSlipThunder, thunderConfigured } from '@/lib/thunder';
import { checkSlip2go, slip2goConfigured } from '@/lib/slip2go';
import { readSlipQr } from '@/lib/slip-read';

/**
 * บริการตรวจสลิปกับธนาคาร (เสียเงินต่อสลิป แต่จับสลิปปลอมได้จริง)
 * SLIP_PROVIDER=slip2go | thunder | slipok · ไม่ตั้ง = ใช้เจ้าที่มีคีย์ เรียงตาม Slip2Go → Thunder → SlipOK
 * ไม่มีทั้งคู่ = ใช้การตรวจเอง (lib/slip-free.ts)
 */
export function slipProvider(): 'slip2go' | 'thunder' | 'slipok' | null {
  const want = process.env.SLIP_PROVIDER;
  if (want === 'slip2go') return slip2goConfigured() ? 'slip2go' : null;
  if (want === 'thunder') return thunderConfigured() ? 'thunder' : null;
  if (want === 'slipok') return slipOkConfigured() ? 'slipok' : null;
  return slip2goConfigured() ? 'slip2go' : thunderConfigured() ? 'thunder' : slipOkConfigured() ? 'slipok' : null;
}
export const slipServiceConfigured = () => slipProvider() !== null;

/** amount = null: ยังไม่รู้ยอด (ผู้เรียกใช้ยอดในสลิปเอง) */
export async function verifySlip(file: Blob, amount: number | null): Promise<SlipResult> {
  const provider = slipProvider();
  if (provider === 'slip2go') {
    const qr = await readSlipQr(Buffer.from(await file.arrayBuffer())).catch(() => null);
    return checkSlip2go(file, qr?.raw || null);
  }
  if (provider === 'thunder') {
    // อ่าน QR เองก่อน (ฟรี) → ส่งแค่ข้อความ QR ให้ Thunder · อ่านไม่ได้ = ส่งรูปให้ Thunder อ่าน
    const qr = await readSlipQr(Buffer.from(await file.arrayBuffer())).catch(() => null);
    const payload = qr && qr.raw.length <= 128 ? qr.raw : null;
    return checkSlipThunder(file, amount, payload);
  }
  return checkSlipOk(file, 'slip.' + (file.type.split('/')[1] || 'jpg'), amount);
}
