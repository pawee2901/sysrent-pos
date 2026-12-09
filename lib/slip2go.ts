import 'server-only';
import type { SlipResult } from '@/lib/slipok';

/**
 * ตรวจสลิปผ่าน Slip2Go (https://connect.slip2go.com — เอกสารอยู่ในแดชบอร์ด เมนู API Connect › REST API)
 * Authorization: Bearer <SLIP2GO_API_SECRET> (ได้จากหน้า Authentication)
 * มี QR (อ่านจากสลิปเอง) → POST /api/verify-slip/qr-code/info  { payload: { qrCode } }
 * ไม่มี → ส่งรูป POST /api/verify-slip/qr-image/info  multipart: file + payload (JSON)
 * เทียบยอด / ผู้รับ / สลิปซ้ำ ทำเองในระบบ (lib/topup-slip.ts) จึงไม่ส่ง checkCondition
 */
const BASE = 'https://connect.slip2go.com/api/verify-slip';

export const slip2goConfigured = () => Boolean(process.env.SLIP2GO_API_SECRET);

type Acc = { name?: string; bank?: { account?: string }; proxy?: { type?: string; account?: string } };
type Party = { account?: Acc; bank?: { id?: string; name?: string } };
type Res = { code?: string; message?: string; data?: { transRef?: string; dateTime?: string; amount?: number | string; ref1?: string; sender?: Party; receiver?: Party } };

/** รหัสที่แปลว่าเจอสลิป */
const OK = new Set(['200000', '200001', '200200']);
const MSG: Record<string, [string, boolean]> = {
  '200404': ['ไม่พบรายการโอนนี้ในระบบธนาคาร — ใช้สลิปจากแอปธนาคารแบบเต็มใบ หรือรอ 2–3 นาทีแล้วลองใหม่', true],
  '200500': ['สลิปนี้ไม่ถูกต้อง (อาจเป็นสลิปปลอม)', false],
  '200501': ['สลิปนี้ถูกใช้ไปแล้ว', false],
};

const party = (p?: Party) => p && {
  displayName: p.account?.name || '',
  name: p.account?.name || '',
  account: { value: p.account?.bank?.account },
  proxy: { type: p.account?.proxy?.type, value: p.account?.proxy?.account },
};

export async function checkSlip2go(file: Blob, qrCode: string | null): Promise<SlipResult> {
  const headers: Record<string, string> = { Authorization: `Bearer ${process.env.SLIP2GO_API_SECRET}` };
  let url: string, body: BodyInit;
  if (qrCode) {
    url = `${BASE}/qr-code/info`;
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify({ payload: { qrCode } });
  } else {
    url = `${BASE}/qr-image/info`;
    const fd = new FormData();
    fd.append('file', file, 'slip.' + (file.type.split('/')[1] || 'jpg'));
    fd.append('payload', JSON.stringify({}));
    body = fd;
  }

  let res: Response;
  try {
    res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(25_000) });
  } catch (e) {
    console.error('[slip2go] network', e);
    return { ok: false, code: null, message: 'เชื่อมต่อระบบตรวจสลิปไม่ได้ กรุณาลองใหม่', retryable: true };
  }
  const j = (await res.json().catch(() => null)) as Res | null;
  if (!j) return { ok: false, code: res.status, message: 'ระบบตรวจสลิปขัดข้อง กรุณาลองใหม่', retryable: true };
  const code = String(j.code ?? '');

  if (!OK.has(code) || !j.data?.transRef) {
    if (MSG[code]) { const [message, retryable] = MSG[code]; return { ok: false, code: res.status, message, retryable }; }
    // 401xxx / 403xxx = คีย์ผิด แพ็กเกจหมด โควตาหมด IP ไม่อยู่ในรายการ — ลูกค้าแก้เองไม่ได้
    if (/^40[13]/.test(code) || res.status === 401 || res.status === 403) {
      console.error('[slip2go] ตั้งค่า/บัญชี Slip2Go มีปัญหา:', code, j.message);
      return { ok: false, code: res.status, message: 'ระบบตรวจสลิปขัดข้อง ทีมงานได้รับแจ้งแล้ว — กรุณาเก็บสลิปไว้ แล้วติดต่อร้านเพื่อดำเนินการให้', retryable: false };
    }
    console.error('[slip2go] ตรวจไม่ผ่าน:', res.status, code, j.message);
    if (/^400/.test(code)) return { ok: false, code: res.status, message: 'อ่านสลิปไม่ได้ — ใช้รูปสลิปจากแอปธนาคารที่เห็น QR ชัด ๆ', retryable: false };
    return { ok: false, code: res.status, message: 'ตรวจสลิปไม่สำเร็จ กรุณาลองใหม่', retryable: res.status >= 500 };
  }

  const s = j.data;
  return {
    ok: true,
    data: {
      transRef: s.transRef!,
      transTimestamp: s.dateTime ?? '',
      amount: Number(s.amount),
      ref1: s.ref1 ?? undefined,
      sendingBank: s.sender?.bank?.name,
      receivingBank: s.receiver?.bank?.name,
      sender: party(s.sender),
      receiver: party(s.receiver),
    },
  };
}
