import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { getShop } from '@/lib/shop';
import { startSession } from '@/lib/auth';
import { shopFlow } from '@/lib/flow-server';
import { to } from '@/lib/routes';
import { GOOGLE_STATE_COOKIE, callbackUrl, emailFromCode, googleOn, shopOrigin, sign, unsign } from '@/lib/google-auth';

type Ctx = { params: Promise<{ step: string }> };
type State = { s: string; n: string; next: string };
type Ticket = State & { e: string };

const safeNext = (n: string | null | undefined) => (n && /^\/(?![/\\])[\w\-/?=&.%]*$/.test(n) ? n : '');
const back = (origin: string, err: string) => NextResponse.redirect(`${origin}${to('/login')}?gerr=${err}`, 303);

/**
 * GET /api/auth/google/start    (หน้าร้าน) → ไปหน้าเลือกบัญชี Google
 * GET /api/auth/google/callback (auth.<root>) ← Google ส่ง code กลับมา → ตั๋วอายุ 2 นาที กลับไปร้าน
 * GET /api/auth/google/finish   (หน้าร้าน) → หาบัญชีที่สมัครด้วยอีเมลนี้ แล้วเข้าสู่ระบบ
 */
export async function GET(req: Request, { params }: Ctx) {
  const { step } = await params;
  const url = new URL(req.url);

  if (step === 'callback') {
    const st = unsign<State>(url.searchParams.get('state'));
    if (!st) return new NextResponse('ลิงก์เข้าสู่ระบบหมดอายุ กรุณากลับไปหน้าร้านแล้วกดเข้าสู่ระบบด้วย Google อีกครั้ง', { status: 400, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    const origin = shopOrigin(st.s, req.url);
    const code = url.searchParams.get('code');
    if (!code) return back(origin, 'cancel');
    const email = await emailFromCode(code, callbackUrl(req.url));
    if (!email) return back(origin, 'google');
    const t = sign({ s: st.s, n: st.n, next: st.next, e: email }, 120);
    return NextResponse.redirect(`${origin}/api/auth/google/finish?t=${encodeURIComponent(t)}`, 303);
  }

  const shop = await getShop();
  if (!shop) return new NextResponse('ไม่พบร้าน', { status: 404 });
  const origin = shopOrigin(shop.slug, req.url);
  const jar = await cookies();

  if (step === 'start') {
    if (!googleOn()) return back(origin, 'off');
    const nonce = randomBytes(16).toString('base64url');
    jar.set(GOOGLE_STATE_COOKIE, nonce, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 600 });
    const state = sign({ s: shop.slug, n: nonce, next: safeNext(url.searchParams.get('next')) }, 600);
    const q = new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: callbackUrl(req.url), response_type: 'code',
      scope: 'openid email', state, prompt: 'select_account',
    });
    return NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${q}`, 303);
  }

  if (step === 'finish') {
    const t = unsign<Ticket>(url.searchParams.get('t'));
    const nonce = jar.get(GOOGLE_STATE_COOKIE)?.value;
    jar.delete(GOOGLE_STATE_COOKIE);
    // ตั๋วต้องเป็นของร้านนี้ และออกให้เบราว์เซอร์เครื่องนี้ (cookie nonce ตรงกัน) — กันคนอื่นส่งลิงก์ตั๋วมาให้กด
    if (!t || t.s !== shop.slug || !nonce || nonce !== t.n) return back(origin, 'expired');
    const { data, error } = await db().from('shop_customers').select('id, blocked').eq('shop_id', shop.id).eq('email', t.e).order('created_at', { ascending: false }).limit(5);
    if (error) return back(origin, 'google');
    const rows = (data ?? []) as { id: string; blocked: boolean }[];
    if (!rows.length) return back(origin, 'noacc');
    const c = rows.find((r) => !r.blocked);
    if (!c) return back(origin, 'blocked');
    await startSession(shop.id, c.id, 30);
    const next = safeNext(t.next) || safeNext((await shopFlow(shop.id)).after) || '/';
    return NextResponse.redirect(`${origin}${next}`, 303);
  }

  return new NextResponse('ไม่พบ', { status: 404 });
}
