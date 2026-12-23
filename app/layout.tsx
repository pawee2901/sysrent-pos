import type { Metadata, Viewport } from 'next';
import { accentVars } from '@/lib/colors';
import { getShop } from '@/lib/shop';
import 'sweetalert2/dist/sweetalert2.min.css';
import './globals.css';
import './themes.css';

export async function generateMetadata(): Promise<Metadata> {
  const s = await getShop();
  return {
    title: s ? { default: `${s.name} — ${s.tagline}`, template: `%s · ${s.name}` } : 'ไม่พบร้าน',
    description: s?.tagline ?? '',
    ...(s?.logo_url ? { icons: { icon: s.logo_url, apple: '/api/app-icon?size=192' } } : {}),
    // รูปตอนแชร์ลิงก์ใน LINE / Facebook: แบนเนอร์ (ถ้ามี) ไม่งั้นโลโก้ร้าน
    ...(s ? { openGraph: { type: 'website', siteName: s.name, title: `${s.name} — ${s.tagline}`, description: s.tagline, locale: 'th_TH',
      ...(s.banner_url || s.logo_url ? { images: [s.banner_url || s.logo_url] } : {}) },
      twitter: { card: s.banner_url ? 'summary_large_image' : 'summary' } } : {}),
  };
}
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

/** ทุกหน้าใช้สีของร้าน (data-accent) · ไม่พบร้าน = หน้าแจ้งเตือนเดียว */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const shop = await getShop();
  return (
    <html lang="th" data-accent={shop?.accent ?? 'indigo'} style={accentVars(shop?.accent ?? 'indigo') as React.CSSProperties}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Anuphan:wght@500;600;700&family=IBM+Plex+Sans+Thai:wght@400;500;600&family=Mali:wght@500;600;700&family=Itim&family=Kanit:wght@400;500;600;700&family=Chakra+Petch:wght@500;600;700&family=Noto+Serif+Thai:wght@500;700&display=swap" rel="stylesheet" />
      </head>
      <body>
        {shop ? children : (
          <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, textAlign: 'center' }}>
            <div className="card card-pad" style={{ maxWidth: 420 }}>
              <h1 style={{ fontSize: 22 }}>ไม่พบร้านนี้</h1>
              <p className="muted">ที่อยู่เว็บไม่ถูกต้อง หรือร้านปิดให้บริการแล้ว</p>
              <a className="btn primary" href="https://sysrent.shop">ไปที่ SysRent</a>
            </div>
          </main>
        )}
      </body>
    </html>
  );
}
