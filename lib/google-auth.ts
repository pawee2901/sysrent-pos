import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

/**
 * เข้าสู่ระบบด้วย Google (OAuth 2.0 แบบ code) สำหรับลูกค้าร้าน
 * Google ไม่รับ redirect URI แบบ wildcard → ทุกร้านใช้ callback เดียวที่ auth.<root> (GOOGLE_AUTH_HOST)
 * แล้วส่งตั๋วที่เซ็นแล้ว (อายุ 2 นาที) กลับไป subdomain ของร้านให้เปิด session เอง
 */
export const GOOGLE_STATE_COOKIE = 'g_state';

export const googleOn = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

const root = () => (process.env.SHOP_ROOT_DOMAIN ?? 'sysrent.shop').toLowerCase();

/** host ของร้าน (ตอนรันในเครื่อง = host ที่เปิดอยู่) */
export function shopOrigin(slug: string, reqUrl: string): string {
  if (process.env.NODE_ENV !== 'production') return new URL(reqUrl).origin;
  return `https://${slug}.${root()}`;
}

/** redirect URI ที่ต้องใส่ใน Google Cloud Console (ค่าเดียวทุกร้าน) */
export function callbackUrl(reqUrl: string): string {
  if (process.env.NODE_ENV !== 'production') return `${new URL(reqUrl).origin}/api/auth/google/callback`;
  return `https://${process.env.GOOGLE_AUTH_HOST || `auth.${root()}`}/api/auth/google/callback`;
}

function key(): Buffer {
  const k = process.env.GOOGLE_CLIENT_SECRET ?? '';
  return createHash('sha256').update(`google-login:${k}:${process.env.ENC_KEY ?? ''}`).digest();
}

/** เซ็นข้อมูลเล็ก ๆ (JSON) ด้วย HMAC · มีวันหมดอายุในตัว */
export function sign(data: Record<string, unknown>, ttlSec: number): string {
  const body = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + ttlSec * 1000 })).toString('base64url');
  return `${body}.${createHmac('sha256', key()).update(body).digest('base64url')}`;
}

export function unsign<T>(token: string | null | undefined): T | null {
  if (!token || token.length > 2000) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = createHmac('sha256', key()).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const d = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return typeof d.exp === 'number' && d.exp > Date.now() ? (d as T) : null;
  } catch { return null; }
}

/** แลก code เป็นอีเมลที่ Google ยืนยันแล้ว (คุยกับ Google ตรงผ่าน HTTPS + client secret จึงเชื่อ id_token ได้โดยไม่ต้องตรวจลายเซ็นซ้ำ) */
export async function emailFromCode(code: string, redirectUri: string): Promise<string | null> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code, redirect_uri: redirectUri, grant_type: 'authorization_code',
      client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!,
    }),
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r?.ok) return null;
  const j = (await r.json().catch(() => null)) as { id_token?: string } | null;
  const part = j?.id_token?.split('.')[1];
  if (!part) return null;
  try {
    const p = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
    const issOk = p.iss === 'https://accounts.google.com' || p.iss === 'accounts.google.com';
    if (!issOk || p.aud !== process.env.GOOGLE_CLIENT_ID || !p.email_verified || typeof p.email !== 'string') return null;
    return p.email.trim().toLowerCase();
  } catch { return null; }
}
