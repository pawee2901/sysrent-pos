import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import { getShop } from '@/lib/shop';
import { accentHex } from '@/lib/colors';

/** ไอคอนแอปร้าน (PNG): โลโก้ร้านบนพื้นขาว (แปลงด้วย sharp รองรับ WebP) · ไม่มีโลโก้ / โหลดไม่ได้ = รูปถุงช้อปปิ้งบนสีร้าน
 *  ?size=96|192|512 · pad=1 = เว้นขอบสำหรับไอคอนแบบ maskable (Android ตัดเป็นวงกลม) */
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const size = [96, 192, 512].includes(Number(q.get('size'))) ? Number(q.get('size')) : 192;
  const pad = q.get('pad') === '1' ? Math.round(size * 0.18) : Math.round(size * 0.08);
  const shop = await getShop();
  const color = shop ? accentHex(shop.accent) : '#5b5bd6';
  const logo = shop?.logo_url && /^https:\/\//.test(shop.logo_url) ? shop.logo_url : '';
  const inner = size - pad * 2;
  // โลโก้ → PNG ด้วย sharp (ตัวสร้างรูปของ next/og อ่าน WebP ไม่ได้ = ได้ไอคอนขาวล้วน)
  if (logo) {
    const png = await logoIcon(logo, size, inner, pad);
    if (png) return new Response(new Uint8Array(png), { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' } });
  }
  const res = new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: color }}>
        <svg width={inner * 0.62} height={inner * 0.62} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 8h14l-1 12H6L5 8z" />
          <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
  res.headers.set('Cache-Control', 'public, max-age=3600');
  return res;
}

/** โหลดโลโก้ (ไม่เกิน 8MB · 6 วินาที) → วางกลางพื้นขาว ขนาด size×size · โหลด / อ่านไม่ได้ = null (ใช้ไอคอนสำรอง) */
async function logoIcon(url: string, size: number, inner: number, pad: number): Promise<Buffer | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(6000), redirect: 'follow', next: { revalidate: 3600 } });
    if (!r.ok) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 8_000_000) return null;
    // สีพื้น = สีมุมซ้ายบนของโลโก้ (โลโก้พื้นดำ → ขอบดำ ไม่เป็นกรอบขาว) · พื้นใส = ขาว
    const flat = await sharp(buf, { limitInputPixels: 40_000_000 }).flatten({ background: '#ffffff' }).png().toBuffer();
    const { data: px } = await sharp(flat).extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
    const bg = { r: px[0], g: px[1], b: px[2], alpha: 1 };
    const body = await sharp(flat).resize({ width: inner, height: inner, fit: 'contain', background: bg }).png().toBuffer();
    return await sharp(body).extend({ top: pad, bottom: size - inner - pad, left: pad, right: size - inner - pad, background: bg }).png().toBuffer();
  } catch (e) {
    console.error('[app-icon]', (e as Error).message);
    return null;
  }
}
