import { to } from '@/lib/routes';
import Link from 'next/link';
import { getShop, baht } from '@/lib/shop';
import { customerEmail, getCustomer, isShopAdmin } from '@/lib/auth';
import { ContactFab } from '@/components/ContactFab';
import { FloatingFx } from '@/components/FloatingFx';
import { FestivalFx } from '@/components/FestivalFx';
import { festOf } from '@/lib/appearance';
import { shapeAttrs } from '@/lib/shape';
import { HoverFx } from '@/components/HoverFx';
import { PageLoader } from '@/components/PageLoader';
import { RefCatch } from '@/components/RefCatch';
import { MusicPlayer } from '@/components/MusicPlayer';
import { fontHref, fontOf, fontStack } from '@/lib/appearance';
import { db } from '@/lib/db';
import { UserMenu } from '@/components/UserMenu';
import { getAgent } from '@/lib/agents';
import { CartProvider, CartCount } from '@/components/Cart';
import { Icon } from '@/components/Icon';
import { Popup } from '@/components/Popup';
import { activeTheme, ownedThemes } from '@/lib/themes';
import { can } from '@/lib/plan';
import { TabBar } from './TabBar';
import { shopContacts } from '@/lib/contacts-server';
import { CONTACT_KINDS, contactHref } from '@/lib/contacts';
import { shopDesign } from '@/lib/palette-server';
import { headOf, paletteVars } from '@/lib/palette';
import { parseLayout } from '@/lib/home-layout';
import { otpWhere } from '@/lib/otp-link';
import { mergeCategories, shopCategories } from '@/lib/categories';
import { Blocks } from '@/components/Blocks';
import '../store.css';
import { ModeScript, ModeToggle } from '@/components/ModeToggle';
import { previewTheme } from '@/lib/theme-preview';
import { themeOf, cardLayoutOf } from '@/lib/themes';
import { accentVars } from '@/lib/colors';

/** โครงหน้าร้าน: หัวเว็บ · เนื้อหา · ท้ายเว็บ · ปุ่ม LINE · เมนูล่าง (มือถือ) */
export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const shop = (await getShop())!;
  // ฟอนต์ / เพลง / เอฟเฟกต์ (แยก query: ยังไม่รัน 0022 = ไม่มี แต่หน้าร้านใช้งานได้)
  const [me, { data: ap, error: apErr }, { data: sh }] = await Promise.all([
    getCustomer(),
    db().from('shops').select('font, effect, loader, music_url').eq('id', shop.id).maybeSingle(),
    db().from('shops').select('btn_radius, box_radius').eq('id', shop.id).maybeSingle(), // ยังไม่รัน 0041 = null = ตามธีม
  ]);
  const { data: hv } = await db().from('shops').select('hover_fx').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0059 = ตามธีม
  const hover = hv?.hover_fx && hv.hover_fx !== 'theme' ? hv.hover_fx : undefined;
  // ความมนปุ่ม/กล่องตามธีม (ค่าที่เคยตั้งเองไม่ใช้แล้ว)
  const shape = shapeAttrs(null, null); void sh;
  // หน้าเพิ่มเติมที่ร้านเปิดไว้ในเมนู (ยังไม่รัน 0035 = ไม่มีเมนู)
  const { data: pageRows } = await db().from('shop_pages').select('slug, title').eq('shop_id', shop.id).eq('in_menu', true).order('sort').order('created_at').limit(20);
  const pages = (pageRows ?? []) as { slug: string; title: string }[];
  const contacts = await shopContacts(shop);
  // โทนสีทั้งร้าน + หัวเว็บ/ท้ายเว็บ (ตั้งในหน้าจัดหน้าร้าน · ยังไม่รัน 0056 = ตามธีม)
  const design = await shopDesign(shop.id);
  const frame = design.frame;
  // กล่องที่ตั้ง "แสดงทุกหน้า" (บนสุด / ล่างสุด) + เมนูหมวดใต้หัวเว็บ — หน้าตาเดียวกันทั้งร้าน
  const [{ data: hl }, catRows] = await Promise.all([
    db().from('shops').select('home_layout').eq('id', shop.id).maybeSingle(),
    frame.catnav ? Promise.all([shopCategories(shop.id), db().from('shop_products').select('category').eq('shop_id', shop.id).eq('active', true).limit(2000)]) : Promise.resolve(null),
  ]);
  // OTP แบบเว็บแยก / ลิงก์เว็บอื่น = ไม่โชว์เมนู OTP ในเว็บร้าน
  const otpInStore = can(shop.plan, 'otp') && (await otpWhere(shop.id, to('/otp-web'))).mode === 'site';
  const every = parseLayout(hl?.home_layout).filter((b) => b.on && b.every);
  const siteTop = every.filter((b) => b.every === 'top'), siteBottom = every.filter((b) => b.every === 'bottom');
  const usedCats = catRows ? new Set(((catRows[1].data ?? []) as { category: string }[]).map((r) => r.category).filter(Boolean)) : null;
  const navCats = catRows && usedCats ? mergeCategories(catRows[0], [...usedCats]).filter((c) => usedCats.has(c)) : [];
  const [isAdmin, agent, email, av] = me ? await Promise.all([isShopAdmin(), getAgent(shop, me.id), customerEmail(me.id),
    db().from('shop_customers').select('avatar_url').eq('id', me.id).maybeSingle()]) : [false, null, '', null]; // ยังไม่รัน 0043 = ไม่มีรูป
  const look = apErr || !can(shop.plan, 'appearance') ? null : ap;
  const font = fontOf(look?.font ?? '');
  const fest = festOf(look?.effect ?? '');
  const pv = await previewTheme();
  const theme = pv ?? activeTheme(shop.theme ?? 'modern', ownedThemes(shop.plan, shop.themes_owned));
  // พื้นหลัง: ธีมโมเดิร์น + แบบมาตรฐาน = ใช้แสงสีของ body · ที่เหลือวาดชั้นพื้นหลังตามธีม / แบบที่ร้านเลือก
  // ดูตัวอย่างธีม = เห็นแบบที่จะได้จริงหลังกดใช้ (เปลี่ยนธีมจริงรีเซ็ตพื้นหลัง · สีที่ตั้งเอง · สีหลัก เป็นของธีม)
  const bg = pv ? 'default' : (shop.bg_style === 'image' && !shop.bg_image) || (shop.bg_style === 'color' && !shop.bg_color) ? 'default' : shop.bg_style;
  const pal = pv ? {} : design.palette;
  const pvAccent = pv ? accentVars(themeOf(pv)?.accent ?? 'indigo') : {};
  return (
    <CartProvider shop={shop.slug}>
    <div className="store" suppressHydrationWarning data-style={theme} data-card={shop.card_style ?? 'white'} data-pc={cardLayoutOf(theme, pv ? null : frame.card)} data-tag={frame.tag ?? 'box'} data-fest={fest ?? undefined} data-hover={hover} data-head={headOf(pal) ? '' : undefined} {...shape.attrs} style={{ ...pvAccent, ...paletteVars(pal), ...shape.vars, ...(bg === 'color' ? { ['--tint' as string]: shop.bg_color } : {}), ...(frame.logoH ? { ['--logo-h' as string]: `${frame.logoH}px` } : {}), ...(font ? { ['--font' as string]: fontStack(font.family), ['--font-head' as string]: fontStack(font.family) } : {}) }}>
      {frame.modeToggle && <ModeScript slug={shop.slug} />}
      {font && <link rel="stylesheet" href={fontHref(font.key)} precedence="default" />}
      <RefCatch />
      <PageLoader kind={look?.loader ?? 'none'} logo={shop.logo_url} />
      {!fest && <FloatingFx effect={look?.effect ?? 'none'} />}
      {(theme !== 'modern' || bg !== 'default') && (
        <div className="shop-bg" data-bg={bg} style={bg === 'image' ? { ['--bg-image' as string]: `url("${shop.bg_image}")` } : bg === 'color' ? { ['--bg-color' as string]: shop.bg_color } : undefined} aria-hidden="true" />
      )}
      {/* ร้านเลือกพื้นหลังเอง = ใช้พื้นหลังนั้นแทนฉากเทศกาล (เหลือแค่เอฟเฟกต์ขยับ) */}
      {fest && <FestivalFx code={fest} scene={bg === 'default'} />}
      {hover && <HoverFx kind={hover} />}
      {shop.announcement && <div className="announce">{shop.announcement}</div>}
      <header className={`top${frame.logo === 'center' ? ' top-center' : ''}`}>
        <div className="wrap top-row">
          {/* มีโลโก้ = แสดงโลโก้อย่างเดียว (รูปยาว/สี่เหลี่ยมได้) · ไม่มี = ตัวอักษรแรก + ชื่อร้าน */}
          <Link href="/" className="shop-brand" aria-label={shop.name}>
            {shop.logo_url ? <img src={shop.logo_url} alt={shop.name} className="shop-logo" />
              : <><span className="shop-mark">{shop.name.slice(0, 1).toUpperCase()}</span>{shop.name}</>}
          </Link>
          {frame.search !== false && <form className="search" action="/" role="search">
            <Icon name="search" size={18} />
            <input className="input" name="q" placeholder="ค้นหาแอป เช่น Netflix, YouTube" aria-label="ค้นหา" />
          </form>}
          <div className="top-acts">
            {look?.music_url && <MusicPlayer url={look.music_url} />}
            {frame.modeToggle && <ModeToggle slug={shop.slug} />}
            {me && <Link href={to('/wallet')} className="wallet-chip" title="เติมเงิน"><Icon name="wallet" size={18} />{baht(me.balance)}</Link>}
            <Link href={to('/cart')} className="icon-btn" aria-label="ตะกร้า"><Icon name="bag" size={22} /><CartCount /></Link>
            {me
              ? <UserMenu username={me.username} contact={me.contact} balance={baht(me.balance)} isAdmin={isAdmin} isAgent={!!agent} email={email} mailOn={can(shop.plan, 'mail')} otpOn={otpInStore} avatar={av?.data?.avatar_url ?? ''} />
              : <Link href={to('/login')} className="btn primary sm">เข้าสู่ระบบ</Link>}
          </div>
        </div>
        {navCats.length > 0 && (
          <nav className="wrap cat-nav" aria-label="หมวดสินค้า">
            <Link href="/">หน้าแรก</Link>{navCats.map((c) => <Link key={c} href={`/?c=${encodeURIComponent(c)}#cat`}>{c}</Link>)}
          </nav>
        )}
        {pages.length > 0 && (
          <nav className="wrap page-nav" aria-label="หน้าของร้าน">
            <Link href="/">หน้าแรก</Link>{pages.map((p) => <Link key={p.slug} href={to(`/page/${p.slug}`)}>{p.title}</Link>)}
          </nav>
        )}
      </header>
      <main className="wrap">
        {siteTop.length > 0 && <div className="site-top"><Blocks blocks={siteTop} /></div>}
        {children}
        {siteBottom.length > 0 && <div className="site-bottom"><Blocks blocks={siteBottom} topbar={false} /></div>}
      </main>
      <footer>
        <div className="wrap">
          <span>{frame.footer ? <span style={{ display: 'block', whiteSpace: 'pre-line', marginBottom: 4 }}>{frame.footer}</span> : null}© {new Date().getFullYear()} {shop.name} · ร้านค้าบน <b>SysRent</b></span>
          {frame.footerLinks !== false && <span><Link href="/">หน้าแรก</Link> · <Link href={to('/orders')}>ออเดอร์</Link> · <Link href={to('/terms')}>เงื่อนไขการใช้งาน</Link>{pages.map((p) => <span key={p.slug}> · <Link href={to(`/page/${p.slug}`)}>{p.title}</Link></span>)}
            {contacts.map((c, i) => <span key={i}> · <a href={contactHref(c)} target={c.kind === 'phone' || c.kind === 'email' ? undefined : '_blank'} rel="noopener noreferrer">{c.label || CONTACT_KINDS[c.kind].label}</a></span>)}</span>}
        </div>
      </footer>
      <ContactFab links={contacts} />
      {pv && (
        <div className="theme-preview-bar" role="status">
          <span>👀 กำลังดูตัวอย่างธีม <b>{themeOf(pv)?.name}</b> · ยังไม่บันทึก ลูกค้าไม่เห็น</span>
          <a className="btn sm" href={to('/admin/settings')}>ไปเลือกธีม</a>
          <a className="btn primary sm" href="/api/admin/theme-preview?off=1">ออกจากตัวอย่าง</a>
        </div>
      )}
      {(shop.popup_text || shop.popup_image) && <Popup shop={shop.slug} text={shop.popup_text} image={shop.popup_image} link={shop.popup_link} />}
      {frame.tabbar !== false && <TabBar loggedIn={!!me} otp={otpInStore} />}
    </div>
    </CartProvider>
  );
}
