import { LineIcon } from '@/components/LineIcon';
import { to } from '@/lib/routes';
import { Fragment } from 'react';
import Link from 'next/link';
import { getAgent, agentPrices, withAgentPrices } from '@/lib/agents';
import { getCustomer } from '@/lib/auth';
import { categoryImages, mergeCategories, shopCategories } from '@/lib/categories';
import { getShop, baht } from '@/lib/shop';
import { loadProducts, type Product } from '@/lib/catalog';
import { db } from '@/lib/db';
import { AppLogo } from '@/components/AppLogo';
import { HALF_OK, SOCIAL, blockStyle, youtubeId, type Block, type NumSrc, numSrc, richStyle } from '@/lib/home-layout';
import { CouponBox, Countdown, FlashTimer, Slider } from '@/components/HomeBits';
import { shopContacts } from '@/lib/contacts-server';
import { latestReviews } from '@/lib/reviews';
import { CONTACT_KINDS, contactHref } from '@/lib/contacts';
import { can } from '@/lib/plan';
import { RequestForm } from '@/components/RequestForm';
import { BrandIcon } from '@/components/BrandIcon';
import { CardAdd } from '@/components/CardAdd';

const short = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, '')}K` : String(n));

const mask = (u: string) => (u.length <= 2 ? u[0] + '*' : `${u[0]}***${u[u.length - 1]}`);
const ago = (iso: string) => {
  const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `${m} นาทีที่แล้ว` : m < 1440 ? `${Math.round(m / 60)} ชม.ที่แล้ว` : `${Math.round(m / 1440)} วันที่แล้ว`;
};

function Card({ p }: { p: Product }) {
  const compare = Math.max(0, ...p.options.map((o) => o.compareAt ?? 0));
  // การ์ดใหญ่ 2 ปุ่ม: ช่วงราคา · ส่วนลด · แพ็กเกจที่ใส่ตะกร้าได้
  const live = p.options.filter((o) => o.active), prices = live.map((o) => o.price), hi = prices.length ? Math.max(...prices) : null;
  const cmp = live.map((o) => (o.compareAt && o.compareAt > o.price ? o.compareAt : null)).filter((x): x is number => x !== null);
  const off = Math.max(0, ...live.map((o) => (o.compareAt && o.compareAt > o.price ? Math.round((1 - o.price / o.compareAt) * 100) : 0)));
  const canAdd = live.filter((o) => o.stock === null || o.stock > 0).map((o) => ({ id: o.id, name: o.name, price: o.price, max: p.fulfillment === 'stock' ? Math.min(20, o.stock ?? 0) : 1 }));
  return (
    <Link href={to(`/p/${p.id}`)} className={`card pcard${p.inStock || p.preorder ? '' : ' out'}`} data-tier={p.tier || undefined}>
      <div className="pcard-img"><AppLogo image={p.image} template={p.template} name={p.name} size="xl" />{(!p.inStock && p.preorder) || (p.fulfillment === 'manual' && !p.badge) ? <span className="pill warn tag">พรีออเดอร์</span> : p.badge && <span className="pill accent plain tag">{p.badge}</span>}{off > 0 && <span className="pcard-off">PROMO {off}%</span>}{p.category && <span className="pcard-cat">{p.category}</span>}</div>
      <div className="pcard-body">
        <span className="pcard-name">{p.name}</span>
        <span className="pcard-price">{p.from !== null && <>{p.options.length > 1 && <small>เริ่ม </small>}{baht(p.from)}</>}{compare > (p.from ?? 0) && <s className="faint" style={{ fontSize: 13, marginLeft: 6, fontWeight: 400 }}>{baht(compare)}</s>}</span>
        <span className="pcard-meta"><span>{p.rating ? <span className="pcard-rate">★ {p.rating.avg.toFixed(1)} <small>({p.rating.count})</small></span> : p.left === null ? (p.fulfillment === 'manual' ? 'พรีออเดอร์' : 'พร้อมส่ง') : p.left ? `เหลือ ${p.left}` : p.preorder ? 'เปิดจอง' : 'หมด'}</span><span>ขายแล้ว {p.sold.toLocaleString('th-TH')}</span></span>
        {/* ปุ่มซื้อ: โชว์เฉพาะการ์ดบางแบบ (.store[data-pc]) */}
        <span className="pcard-cta" aria-hidden>{p.inStock ? 'ซื้อเลย' : p.preorder ? 'จองเลย' : 'หมด'}</span>
        {/* การ์ดใหญ่ 2 ปุ่ม (.store[data-pc="big"]) */}
        <span className="pcard-info"><span className={`pcard-stock${p.inStock ? '' : ' no'}`}>{p.fulfillment === 'manual' ? 'พรีออเดอร์' : p.left === null ? 'พร้อมส่ง' : p.left ? `เหลือ ${p.left} ชิ้น` : p.preorder ? 'เปิดจอง' : 'หมด'}</span><small>· ขายแล้ว {short(p.sold)} ชิ้น</small></span>
        <span className="pcard-range">{p.from !== null && <b>{baht(p.from)}{hi !== null && hi > p.from ? ` – ${baht(hi)}` : ''}</b>}{cmp.length > 0 && <s>{baht(Math.min(...cmp))}{Math.max(...cmp) > Math.min(...cmp) ? ` – ${baht(Math.max(...cmp))}` : ''}</s>}</span>
        <span className="pcard-btns"><span className="pcard-buy">{p.inStock ? 'ซื้อทันที' : p.preorder ? 'จองเลย' : 'หมด'}</span><CardAdd href={to(`/p/${p.id}`)} product={{ id: p.id, name: p.name, image: p.image, template: p.template, ask: p.askInfo }} options={p.inStock ? canAdd : []} /></span>
      </div>
    </Link>
  );
}

const Stars = ({ n = 5 }: { n?: number }) => <span className="hb-stars" aria-label={`${n} ดาว`}>{'★'.repeat(n)}<i>{'★'.repeat(5 - n)}</i></span>;

/** แสดงกล่องที่ร้านจัดไว้ (หน้าแรก + หน้าเพิ่มเติม) · c / q = หมวด / คำค้นของกล่องสินค้าทั้งหมด */
export async function Blocks({ blocks: input, c = '', q = '', all: showAll = false, topbar = true }: { blocks: Block[]; c?: string; q?: string; all?: boolean; topbar?: boolean }) {
  const shop = (await getShop())!;
  const d = db();
  // กล่องกิจกรรม: คนสมัครสมาชิกใหม่ (เฉพาะเมื่อมีกล่องที่ต้องแสดงคนสมัคร)
  const wantJoin = input.some((b) => b.on && b.type === 'live' && (b.events ?? 'all') !== 'buy');
  const [all, { count: members }, { data: recent }, me, { data: pc }, { data: joined }] = await Promise.all([
    loadProducts(shop.id),
    d.from('shop_customers').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id),
    d.from('shop_orders').select('paid_at, customer_id, shop_customers(username), shop_order_items(name)').eq('shop_id', shop.id).not('paid_at', 'is', null).order('paid_at', { ascending: false }).limit(20),
    getCustomer(),
    d.from('shops').select('promo_cards').eq('id', shop.id).maybeSingle(), // ยังไม่รัน 0031 = ไม่แสดงกล่องรูป
    wantJoin ? d.from('shop_customers').select('id, username, created_at').eq('shop_id', shop.id).order('created_at', { ascending: false }).limit(20) : Promise.resolve({ data: [] }),
  ]);
  const layout = input.filter((b) => b.on);
  const contacts = layout.some((b) => b.type === 'contact') ? await shopContacts(shop) : [];
  // กล่องรีวิวจริง: โหลดตามเงื่อนไขของแต่ละกล่อง
  const realRev = new Map(await Promise.all(layout.filter((b) => b.type === 'realreviews').map(async (b) => [b.id, await latestReviews(shop.id, Math.min(24, b.limit ?? 6), b.minStars ?? 1, b.ids?.[0])] as const)));
  // อันดับคนเติมเงิน (แพ็กที่มีระบบนี้): รวมยอดเติมที่จ่ายแล้วต่อคน ตามช่วงของแต่ละกล่อง
  const rankBlocks = can(shop.plan, 'leaderboard') ? layout.filter((b) => b.type === 'toprank') : [];
  const ranks = new Map<string, { name: string; total: number; times: number }[]>();
  if (rankBlocks.length) {
    const sinceOf = (p: Block['period']) => {
      if (p === 'all') return null;
      const now = new Date(Date.now() + 7 * 3_600_000);
      const start = p === 'week' ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - ((now.getUTCDay() + 6) % 7))) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
      return new Date(start.getTime() - 7 * 3_600_000).toISOString();
    };
    const periods = [...new Set(rankBlocks.map((b) => b.period ?? 'month'))];
    await Promise.all(periods.map(async (p) => {
      let q = d.from('shop_topups').select('customer_id, amount, shop_customers(username)').eq('shop_id', shop.id).eq('status', 'paid');
      const since = sinceOf(p);
      if (since) q = q.gte('paid_at', since);
      const { data: tops } = await q.order('paid_at', { ascending: false }).limit(20000);
      const sum = new Map<string, { name: string; total: number; times: number }>();
      for (const t of (tops ?? []) as unknown as { customer_id: string; amount: number; shop_customers: { username: string } | null }[]) {
        const x = sum.get(t.customer_id) ?? { name: t.shop_customers?.username ?? '', total: 0, times: 0 };
        x.total += Number(t.amount); x.times++; sum.set(t.customer_id, x);
      }
      ranks.set(p, [...sum.values()].sort((a, z) => z.total - a.total));
    }));
  }
  const promos = (Array.isArray(pc?.promo_cards) ? pc.promo_cards as { image?: string; link?: string }[] : []).filter((x) => x.image);
  // ตัวแทน (ร้าน Pro): เห็นราคาตัวแทน · ราคาปกติขีดฆ่า
  const agent = await getAgent(shop, me?.id);
  const products = agent ? withAgentPrices(all, await agentPrices(all.flatMap((p) => p.options.map((o) => o.id)))) : all;
  // ปุ่มหมวด: เรียงตามที่ร้านตั้ง · แสดงเฉพาะหมวดที่มีสินค้า
  const used = new Set(products.map((p) => p.category).filter(Boolean));
  const cats = mergeCategories(await shopCategories(shop.id), [...used]).filter((x) => used.has(x));
  // รูปปกหมวด (เฉพาะเมื่อมีกล่องหมวดแบบรูปปกใหญ่ · ยังไม่รัน 0055 = ใช้โลโก้สินค้าแทน)
  const catImgs = c || input.some((b) => b.on && ((b.type === 'cats' && b.variant === 'cover') || b.type === 'catrows')) ? await categoryImages(shop.id) : { ready: false, map: {} as Record<string, string> };
  const term = q.trim().toLowerCase();
  const shown = products.filter((p) => (!c || p.category === c) && (!term || p.name.toLowerCase().includes(term)));
  const ready = products.reduce((s, p) => s + (p.left ?? 0), 0);
  // กล่องตัวเลขเด่น: ตัวเลขจริงจากระบบ (โหลดเฉพาะที่กล่องใช้)
  const numNeed = new Set(layout.filter((b) => b.type === 'numbers').flatMap((b) => (b.items ?? []).map(numSrc)));
  // ขายไปแล้ว: นับทุกชิ้นที่ส่งแล้วทั้งร้าน (รวมสินค้าที่ปิดขาย / ออเดอร์เก่าที่ย้ายมาจากเว็บเดิม)
  const soldNeed = numNeed.has('sold') || layout.some((b) => b.on && b.type === 'stats');
  const [{ count: paidCount }, { data: buyerRows }, { count: soldCount }] = await Promise.all([
    numNeed.has('orders') ? d.from('shop_orders').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).not('paid_at', 'is', null) : Promise.resolve({ count: 0 }),
    numNeed.has('repeat') ? d.from('shop_orders').select('customer_id').eq('shop_id', shop.id).not('paid_at', 'is', null).not('customer_id', 'is', null).limit(20000) : Promise.resolve({ data: [] }),
    soldNeed ? d.from('shop_order_items').select('id, shop_orders!inner(shop_id)', { count: 'exact', head: true }).eq('shop_orders.shop_id', shop.id).eq('status', 'delivered') : Promise.resolve({ count: 0 }),
  ]);
  const sold = soldCount ?? 0;
  const rated = products.filter((p) => p.rating);
  const revCount = rated.reduce((s, p) => s + p.rating!.count, 0);
  const revAvg = revCount ? rated.reduce((s, p) => s + p.rating!.avg * p.rating!.count, 0) / revCount : 0;
  const perBuyer = new Map<string, number>();
  for (const r of (buyerRows ?? []) as { customer_id: string }[]) perBuyer.set(r.customer_id, (perBuyer.get(r.customer_id) ?? 0) + 1);
  const repeaters = [...perBuyer.values()].filter((n) => n > 1).length;
  const n = (v: number | null | undefined) => (v ? v.toLocaleString('th-TH') : null);
  /** ค่าจริงของตัวเลข · ยังไม่มีข้อมูล = 0 / – (แสดงครบทุกช่องตามที่ร้านตั้งไว้) */
  const numVal = (s: NumSrc): string => (
    s === 'members' ? n(members) ?? '0' : s === 'orders' ? n(paidCount) ?? '0' : s === 'sold' ? n(sold) ?? '0' : s === 'ready' ? n(ready) ?? '0' : s === 'reviews' ? n(revCount) ?? '0'
      : s === 'rating' ? (revCount ? revAvg.toFixed(1) : '–') : perBuyer.size ? `${Math.round((repeaters / perBuyer.size) * 100)}%` : '–');
  type R = { paid_at: string; customer_id: string | null; shop_customers: { username: string } | null; shop_order_items: { name: string }[] };
  const recentRows = (recent ?? []) as unknown as R[];
  // รูปโปรไฟล์ลูกค้า (เฉพาะเมื่อมีการ์ดกิจกรรม · ยังไม่รัน 0043 = error = ใช้ตัวอักษรแรก)
  const pics = new Map<string, string>();
  type J = { id: string; username: string; created_at: string };
  const joinRows = (joined ?? []) as J[];
  const ids = [...new Set([...recentRows.map((r) => r.customer_id), ...joinRows.map((j) => j.id)].filter((x): x is string => !!x))];
  if (ids.length && input.some((b) => b.on && b.type === 'live' && b.variant === 'feed')) {
    const { data: av } = await d.from('shop_customers').select('id, avatar_url').in('id', ids).not('avatar_url', 'is', null);
    for (const x of (av ?? []) as { id: string; avatar_url: string }[]) pics.set(x.id, x.avatar_url);
  }
  const buys = recentRows.map((r) => {
    const u = r.shop_customers?.username ?? '';
    const items = r.shop_order_items.map((x) => x.name);
    return {
      kind: 'buy' as const, at: r.paid_at,
      who: u ? `@${mask(u)}` : 'ลูกค้า', what: (items[0] ?? 'สินค้า').split(' · ')[0], when: ago(r.paid_at),
      // การ์ดกิจกรรม: ตัวแรกของชื่อ + จุดปิดที่เหลือ · ชื่อสินค้าเต็ม (หลายชิ้น = + อีก n)
      avatar: (r.customer_id && pics.get(r.customer_id)) || '',
      dots: u ? `${u[0]}${'•'.repeat(Math.min(10, Math.max(3, u.length - 1)))}` : 'ลูกค้า', initial: (u[0] ?? '?').toUpperCase(),
      full: `${items[0] ?? 'สินค้า'}${items.length > 1 ? ` + อีก ${items.length - 1}` : ''}`,
    };
  });
  const joins = joinRows.map((j) => ({
    kind: 'join' as const, at: j.created_at, who: `@${mask(j.username)}`, what: '', when: ago(j.created_at),
    avatar: pics.get(j.id) ?? '', dots: `${j.username[0] ?? '?'}${'•'.repeat(Math.min(10, Math.max(3, j.username.length - 1)))}`, initial: (j.username[0] ?? '?').toUpperCase(), full: '',
  }));
  /** รายการของกล่องกิจกรรม: ซื้อ / สมัคร เรียงใหม่สุดก่อน */
  const liveOf = (ev: Block['events']) => (ev === 'buy' ? buys : ev === 'join' ? joins : [...buys, ...joins].sort((a, z) => z.at.localeCompare(a.at)));
  const act = (l: { kind: 'buy' | 'join'; full: string; what: string }, short = false) => (l.kind === 'join' ? 'สมัครสมาชิก' : `ซื้อ ${short ? l.what : l.full}`);

  const builtin: Record<string, React.ReactNode> = {
    hero: (shop.banner_url ? (shop.banner_link
        ? <a href={shop.banner_link} className="banner"><img src={shop.banner_url} alt={shop.name} /></a>
        : <div className="banner"><img src={shop.banner_url} alt={shop.name} /></div>) : (
      <section className={`hero${products.length ? '' : ' solo'}`}>
        <div>
          <span className="pill accent plain">ส่งอัตโนมัติ 24 ชั่วโมง</span>
          <h1 style={{ marginTop: 12 }}>{shop.tagline.includes(' ') ? <>{shop.tagline.split(' ').slice(0, -1).join(' ')}<br /><em>{shop.tagline.split(' ').slice(-1)}</em></> : shop.tagline}</h1>
          <p>สแกนจ่ายพร้อมเพย์ ระบบตรวจสลิปและส่งรหัสให้เองภายในไม่กี่วินาที มีปัญหาทักร้านได้ตลอด</p>
          <div className="hero-acts"><a href="#cat" className="btn primary lg">เลือกซื้อเลย</a><Link href={to('/orders')} className="btn lg">ประวัติการซื้อ</Link></div>
          <div className="hero-ticks"><span>ตรวจสลิปอัตโนมัติ</span><span>รับประกันตลอดอายุ</span><span>ดูแลทาง LINE</span></div>
        </div>
        {products.length > 0 && <div className="hero-art">{products.slice(0, 6).map((p) => <AppLogo key={p.id} image={p.image} template={p.template} name={p.name} />)}</div>}
      </section>)),
    promos: promos.length > 0 && (
        <div className="promos">{promos.map((x, i) => x.link
          ? <a key={i} href={x.link} className="promo"><img src={x.image} alt="" loading={i > 3 ? 'lazy' : undefined} /></a>
          : <div key={i} className="promo"><img src={x.image} alt="" loading={i > 3 ? 'lazy' : undefined} /></div>)}</div>
      ),
    live: null, // แสดงตามแบบที่เลือก (ดู render)
    stats: (<div className="stats">
        <div className="card stat"><b className="num">{(members ?? 0).toLocaleString('th-TH')}</b><span>สมาชิก</span></div>
        <div className="card stat"><b className="num">{sold.toLocaleString('th-TH')}</b><span>ขายไปแล้ว</span></div>
        <div className="card stat"><b className="num">{ready.toLocaleString('th-TH')}</b><span>พร้อมส่งตอนนี้</span></div>
      </div>),
    products: (<section className="sec" id="cat">
        <div className="sec-head"><h2>{term ? `ผลการค้นหา "${q}"` : 'สินค้าทั้งหมด'}</h2><span className="muted" style={{ fontSize: 14 }}>{shown.length} รายการ</span></div>
        {cats.length > 1 && (
          <div className="chips" style={{ marginBottom: 14 }}>
            <Link href="/#cat" className={`chip${c ? '' : ' on'}`}>ทั้งหมด</Link>
            {cats.map((x) => <Link key={x} href={`/?c=${encodeURIComponent(x)}#cat`} className={`chip${x === c ? ' on' : ''}`}>{x}</Link>)}
          </div>
        )}
        {shown.length ? <div className="grid">{shown.map((p) => <Card key={p.id} p={p} />)}</div>
          : <div className="card success"><p className="muted">{products.length ? 'ไม่พบสินค้าที่ค้นหา' : 'ร้านกำลังเตรียมสินค้า แวะมาใหม่เร็ว ๆ นี้นะ'}</p></div>}
      </section>),
    how: (<section className="sec">
        <div className="sec-head"><h2>ซื้อง่าย 3 ขั้นตอน</h2></div>
        <div className="how">
          <div className="card"><span className="how-n">1</span><div><b>เลือกแอปและแพ็กเกจ</b><span>มีให้เลือกหลายระยะเวลา</span></div></div>
          <div className="card"><span className="how-n">2</span><div><b>สแกนจ่ายพร้อมเพย์</b><span>อัปสลิป ระบบตรวจให้อัตโนมัติ</span></div></div>
          <div className="card"><span className="how-n">3</span><div><b>ได้รหัสทันที</b><span>ดูได้ที่ &quot;บัญชีของฉัน&quot; ตลอดอายุ</span></div></div>
        </div>
      </section>),
  };
  // ลูกค้าค้นหา / กดหมวด แต่ร้านซ่อนกล่องสินค้าไว้ = แสดงผลค้นหาไว้บนสุด
  const blocks: Block[] = (term || c) && !layout.some((b) => b.type === 'products') ? [{ id: 'products', type: 'products', on: true }, ...layout] : layout;
  const pickOf = (b: Block) => {
    const lim = Math.min(24, Math.max(1, b.limit ?? 4));
    if (b.pick === 'ids') return (b.ids ?? []).map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p).slice(0, lim);
    const pool = b.pick === 'cat' ? products.filter((p) => p.category === b.category) : [...products].sort((a, z) => z.sold - a.sold);
    return pool.slice(0, lim);
  };
  const go = (href: string | undefined, cls: string, inner: React.ReactNode) => href
    ? (href.startsWith('/') ? <Link href={href} className={cls}>{inner}</Link> : <a href={href} className={cls} target="_blank" rel="noopener noreferrer">{inner}</a>)
    : <div className={cls}>{inner}</div>;
  function render(b: Block): React.ReactNode {
    if (b.type === 'live') {
      // จำนวนแถวที่ร้านเลือกเอง 1–20 (ไม่ตั้ง = การ์ด 5 · แบบอื่น 4)
      const list = liveOf(b.events).slice(0, Math.min(20, Math.max(1, b.limit ?? (b.variant === 'feed' ? 5 : 4))));
      if (!list.length) return null;
      if (b.variant === 'feed') return (
        <section className="hb hb-feed">
          <div className="hb-feed-head"><div>{(b.label ?? 'STORE FEED') && <small>{b.label ?? 'STORE FEED'}</small>}<h2>{b.title || 'กิจกรรมล่าสุด'}</h2>{b.text && <p>{b.text}</p>}</div>{(b.badge ?? 'อัปเดตสด') && <span className="hb-feed-live"><i />{b.badge ?? 'อัปเดตสด'}</span>}</div>
          <ul>{list.map((l, i) => <li key={i}><span className="hb-feed-av">{l.avatar ? <img src={l.avatar} alt="" loading="lazy" /> : l.initial}</span><span className="hb-feed-txt"><b>{l.dots}</b> {act(l)}</span><time>{l.when}</time></li>)}</ul>
        </section>);
      if (b.variant === 'ticker') return (
        <div className="hb hb-marquee hb-ticker" aria-label="ลูกค้าที่เพิ่งซื้อ"><div aria-hidden>{[0, 1].map((k) => <span key={k}>{list.map((l) => `•  ${l.who} ${act(l, true)} · ${l.when}`).join('     ')}</span>)}</div></div>);
      return <div className="live"><span className="live-dot" />{list.map((l, i) => <span key={i}>{i > 0 && <span className="faint">• </span>}<b>{l.who}</b> {act(l, true)} · {l.when}</span>)}</div>;
    }
    if (b.type === 'products') {
      // สินค้าทั้งหมด: ร้านตั้งหัวข้อ · รูปแบบ · การเรียง · จำนวน ได้ (ค้นหา / กดหมวด = แสดงครบทุกชิ้น)
      const by = b.sort ?? 'shop';
      const sorted = by === 'best' ? [...shown].sort((a, z) => z.sold - a.sold) : by === 'low' ? [...shown].sort((a, z) => (a.from ?? 1e9) - (z.from ?? 1e9)) : by === 'high' ? [...shown].sort((a, z) => (z.from ?? -1) - (a.from ?? -1)) : shown;
      const list = !term && !c && !showAll && b.limit ? sorted.slice(0, b.limit) : sorted;
      const body = !list.length ? <div className="card success"><p className="muted">{products.length ? 'ไม่พบสินค้าที่ค้นหา' : 'ร้านกำลังเตรียมสินค้า แวะมาใหม่เร็ว ๆ นี้นะ'}</p></div>
        : b.variant === 'list' ? <div className="card hb-plist">{list.map((p) => <Link key={p.id} href={to(`/p/${p.id}`)}><AppLogo image={p.image} template={p.template} name={p.name} /><span>{p.name}<small>{p.fulfillment === 'manual' ? 'พรีออเดอร์' : p.left === null ? 'พร้อมส่ง' : p.left ? `เหลือ ${p.left}` : p.preorder ? 'เปิดจอง' : 'หมด'}</small></span><b>{p.from !== null ? baht(p.from) : ''}</b></Link>)}</div>
        : <div className={b.variant === 'scroll' ? 'hb-scroll' : 'grid'}>{list.map((p) => <Card key={p.id} p={p} />)}</div>;
      return (<section className="sec" id="cat">
        <div className="sec-head"><h2>{term ? `ผลการค้นหา "${q}"` : b.title || 'สินค้าทั้งหมด'}</h2>{!b.noCount && <span className="muted" style={{ fontSize: 14 }}>{shown.length} รายการ</span>}</div>
        {cats.length > 1 && !b.noChips && (
          <div className="chips" style={{ marginBottom: 14 }}>
            <Link href="/#cat" className={`chip${c ? '' : ' on'}`}>ทั้งหมด</Link>
            {cats.map((x) => <Link key={x} href={`/?c=${encodeURIComponent(x)}#cat`} className={`chip${x === c ? ' on' : ''}`}>{x}</Link>)}
          </div>
        )}
        {body}
        {list.length < sorted.length && <div style={{ textAlign: 'center', marginTop: 14 }}><Link href="/?all=1#cat" className="btn">ดูสินค้าทั้งหมด ({sorted.length}) ›</Link></div>}
      </section>);
    }
    if (b.type in builtin) return builtin[b.type];
    if (b.type === 'featured') {
      const list = pickOf(b);
      if (!list.length) return null;
      const body = b.variant === 'list'
        ? <div className="card hb-plist">{list.map((p) => <Link key={p.id} href={to(`/p/${p.id}`)}><AppLogo image={p.image} template={p.template} name={p.name} /><span>{p.name}<small>{p.left === null ? 'พร้อมส่ง' : p.left ? `เหลือ ${p.left}` : 'หมด'}</small></span><b>{p.from !== null ? baht(p.from) : ''}</b></Link>)}</div>
        : <div className={b.variant === 'scroll' ? 'hb-scroll' : 'grid'}>{list.map((p) => <Card key={p.id} p={p} />)}</div>;
      return <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}{body}</section>;
    }
    if (b.type === 'flashsale') {
      // หมดเวลาแล้ว = ซ่อนทั้งกล่อง
      if (!b.until || !(new Date(`${b.until}:00+07:00`).getTime() > Date.now())) return null; // ไฟล์นี้เป็นฝั่งเซิร์ฟเวอร์ (untilMs อยู่ในไฟล์ client)
      const list = pickOf(b);
      if (!list.length) return null;
      return (
        <section className="hb hb-flash">
          <div className="hb-flash-head"><h2><span aria-hidden className="hb-flash-ic"><LineIcon icon="⚡" size={22} /></span>{b.title || 'FLASH SALE'}</h2><FlashTimer until={b.until} /></div>
          <div className="hb-flash-row">{list.map((p) => {
            const was = Math.max(0, ...p.options.map((o) => o.compareAt ?? 0));
            const off = was > (p.from ?? 0) && p.from ? Math.round((1 - p.from / was) * 100) : 0;
            const total = p.left === null ? 0 : p.sold + p.left;
            const pct = total ? Math.min(100, Math.round((p.sold / total) * 100)) : Math.min(95, 30 + p.sold);
            return (
              <Link key={p.id} href={to(`/p/${p.id}`)} className="card hb-flash-card">
                {off > 0 && <em className="hb-flash-off">-{off}%</em>}
                <div className="hb-flash-img"><AppLogo image={p.image} template={p.template} name={p.name} size="xl" /></div>
                <b className="hb-flash-name">{p.name}</b>
                <div className="hb-flash-price">{p.from !== null && <b>{p.options.length > 1 && <small>เริ่ม </small>}{baht(p.from)}</b>}{was > (p.from ?? 0) && <s>{baht(was)}</s>}</div>
                <div className="hb-flash-bar" aria-label={`ขายแล้ว ${p.sold}`}><i style={{ width: `${pct}%` }} /><span>{p.inStock ? `ขายแล้ว ${p.sold.toLocaleString('th-TH')}` : 'หมดแล้ว'}</span></div>
              </Link>);
          })}</div>
        </section>);
    }
    if (b.type === 'top10') {
      const list = [...products].filter((p) => p.sold > 0).sort((a, z) => z.sold - a.sold).slice(0, Math.min(10, Math.max(3, b.limit ?? 10)));
      if (!list.length) return null;
      return (
        <section className="hb hb-top10">
          {b.title && <div className="sec-head"><h2>{b.title}</h2></div>}
          <div className="hb-top10-row">{list.map((p, i) => (
            <Link key={p.id} href={to(`/p/${p.id}`)} className="hb-top10-item" aria-label={`อันดับ ${i + 1} ${p.name}`}>
              <span className="hb-top10-n" aria-hidden>{i + 1}</span>
              <span className="card hb-top10-card"><AppLogo image={p.image} template={p.template} name={p.name} size="xl" />
                <b>{p.name}</b>{p.from !== null && <small>{baht(p.from)}</small>}</span>
            </Link>))}</div>
        </section>);
    }
    if (b.type === 'toprank') {
      const list = (ranks.get(b.period ?? 'month') ?? []).slice(0, Math.min(10, Math.max(3, b.limit ?? 5)));
      if (!list.length) return null;
      const medal = ['🥇', '🥈', '🥉'];
      const span = b.period === 'week' ? 'สัปดาห์นี้' : b.period === 'all' ? 'ตั้งแต่เปิดร้าน' : 'เดือนนี้';
      return (
        <section className="hb hb-rank">
          <div className="sec-head"><h2>{b.title || 'อันดับคนเติมเงิน'}</h2><span className="hb-rank-span">{span}</span></div>
          <div className={`hb-rank-podium n${Math.min(3, list.length)}`}>{list.slice(0, 3).map((x, i) => (
            <div key={i} className={`card hb-rank-top r${i + 1}`}>
              <span className="hb-rank-medal" aria-label={`อันดับ ${i + 1}`}>{medal[i]}</span>
              <span className="hb-rank-av">{(x.name || '?').slice(0, 1).toUpperCase()}</span>
              <b>{mask(x.name || 'ลูกค้า')}</b>
              {!b.hideAmount && <span className="hb-rank-amt">{baht(x.total)}</span>}
              <small className="muted">เติม {x.times} ครั้ง</small>
            </div>))}</div>
          {list.length > 3 && <ol className="card hb-rank-list" start={4}>{list.slice(3).map((x, i) => (
            <li key={i}><span className="hb-rank-n">{i + 4}</span><b>{mask(x.name || 'ลูกค้า')}</b>{!b.hideAmount && <span className="hb-rank-amt">{baht(x.total)}</span>}</li>))}</ol>}
        </section>);
    }
    if (b.type === 'request') {
      if (!can(shop.plan, 'requests')) return null;
      return <RequestForm title={b.title} text={b.text} label={b.label} loggedIn={!!me} />;
    }
    if (b.type === 'text') return b.title || b.text ? <section className={`card hb hb-text${b.align === 'center' ? ' center' : ''}`}>{b.title && <h2>{b.title}</h2>}{b.text && <p>{b.text}</p>}</section> : null;
    if (b.type === 'richmenu') {
      const rs = richStyle(b.grid, b.ratio);
      const cells = Array.from({ length: rs.cells }, (_, i) => b.items?.[i] ?? {});
      if (!cells.some((x) => x.image || x.q)) return null;
      return (
        <section className="hb hb-rich" style={rs.grid} aria-label={b.title || 'เมนูร้าน'}>
          {cells.map((x, i) => go(x.link || undefined, 'hb-rich-cell', x.image ? <img src={x.image} alt={x.q ?? ''} loading="lazy" /> : <span>{x.q}</span>))
            .map((el, i) => <div key={i} style={{ display: 'contents' }}>{i === 0 ? <div className="hb-rich-wrap" style={rs.first}>{el}</div> : <div className="hb-rich-wrap">{el}</div>}</div>)}
        </section>);
    }
    if (b.type === 'image') return b.image ? go(b.link, 'hb hb-image', <img src={b.image} alt={b.title ?? ''} loading="lazy" />) : null;
    if (b.type === 'notice') return b.text ? go(b.link, `hb hb-notice ${b.tone ?? 'accent'}`, <span>{b.text}</span>) : null;
    if (b.type === 'button') return b.label ? <div className="hb hb-btn">{go(b.link, 'btn primary lg', b.label)}</div> : null;
    if (b.type === 'video') {
      const id = youtubeId(b.video);
      return id ? <section className="hb hb-video">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-frame"><iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={b.title || 'วิดีโอ'} loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen /></div></section> : null;
    }
    if (b.type === 'space') return <div className={`hb-space ${b.size ?? 'm'}`} aria-hidden />;
    if (b.type === 'divider') return <hr className="hb hb-hr" />;
    if (b.type === 'realreviews') {
      const rv = realRev.get(b.id);
      if (!rv?.list.length) return null;
      return (
        <section className="hb">
          <div className="sec-head"><h2>{b.title || 'รีวิวจากผู้ซื้อจริง'}</h2>{rv.rating && <span className="hb-rate">★ {rv.rating.avg.toFixed(1)} <small>· {rv.rating.count} รีวิว</small></span>}</div>
          <div className="hb-reviews">{rv.list.map((r) => (
            <figure key={r.id} className="card">
              <Stars n={r.stars} />
              {r.body && <blockquote>{r.body}</blockquote>}
              <figcaption><span>{r.who.slice(0, 1).toUpperCase()}</span>{r.who}<small className="muted"> · {r.product.split(' · ')[0] || 'สินค้า'} · {r.when}</small></figcaption>
              {r.reply && <div className="rv-reply"><b>ร้านตอบกลับ</b><p>{r.reply}</p></div>}
            </figure>))}</div>
        </section>);
    }
    if (b.type === 'heading') return <div className={`hb hb-heading ${b.size ?? 'm'}${b.align === 'left' ? '' : ' center'}`}>{b.title && <h2>{b.title}</h2>}{b.text && <p>{b.text}</p>}</div>;
    if (b.type === 'slider') {
      const pics = (b.items ?? []).filter((x) => x.image) as { image: string; link?: string }[];
      return pics.length ? <Slider items={pics} /> : null;
    }
    if (b.type === 'cta') return (
      <section className={`hb hb-cta ${b.tone ?? 'accent'}${b.image ? ' pic' : ''}`} style={b.image ? { backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.72), rgba(0,0,0,.25)), url("${b.image}")` } : undefined}>
        <div>{b.title && <h2>{b.title}</h2>}{b.text && <p>{b.text}</p>}</div>
        {b.label && b.link && go(b.link, 'btn lg', b.label)}
      </section>);
    if (b.type === 'features' || b.type === 'numbers' || b.type === 'badges') {
      const list = (b.items ?? []).map((x) => { const s = b.type === 'numbers' ? numSrc(x) : null; return s ? { ...x, q: numVal(s) } : x; }).filter((x) => x.q);
      if (!list.length) return null;
      const cls = b.type === 'features' ? 'hb-feats' : b.type === 'numbers' ? 'hb-nums' : 'hb-badges';
      return <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className={cls} style={{ ['--cols' as string]: b.cols ?? Math.min(4, list.length) } as React.CSSProperties}>{list.map((x, i) => (
        <div key={i} className={b.type === 'badges' ? '' : 'card'}>{x.icon && <span className="hb-ic"><LineIcon icon={x.icon} size={b.type === 'badges' ? 18 : 22} /></span>}<b>{x.q}</b>{x.a && <span className="hb-sub">{x.a}</span>}</div>))}</div></section>;
    }
    if (b.type === 'steps') {
      const list = (b.items ?? []).filter((x) => x.q);
      return list.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<ol className="hb-steps">{list.map((x, i) => <li key={i} className="card"><span className="how-n">{i + 1}</span><div><b>{x.q}</b>{x.a && <span>{x.a}</span>}</div></li>)}</ol></section> : null;
    }
    if (b.type === 'reviews') {
      const list = (b.items ?? []).filter((x) => x.a || x.q);
      return list.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-reviews">{list.map((x, i) => (
        <figure key={i} className="card"><Stars n={x.stars ?? 5} />{x.a && <blockquote>{x.a}</blockquote>}<figcaption>{x.image ? <img src={x.image} alt="" /> : <span>{(x.q || 'ล').slice(0, 1)}</span>}{x.q}</figcaption></figure>))}</div></section> : null;
    }
    if (b.type === 'pricelist') {
      const list = (b.items ?? []).filter((x) => x.q);
      return list.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="card hb-prices">{list.map((x, i) => <Fragment key={i}>{go(x.link, 'hb-price-row', <><span>{x.q}</span><i /><b>{x.a}</b></>)}</Fragment>)}</div>{b.text && <p className="muted" style={{ fontSize: 13 }}>{b.text}</p>}</section> : null;
    }
    if (b.type === 'marquee') return b.text ? <div className={`hb hb-marquee ${b.tone ?? 'dark'}`} aria-label={b.text}><div aria-hidden><span>{b.text}</span><span>{b.text}</span></div></div> : null;
    if (b.type === 'logos') {
      const pics = (b.items ?? []).filter((x) => x.image);
      return pics.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-logos">{pics.map((x, i) => <div key={i}>{go(x.link, 'hb-logo', <img src={x.image} alt="" loading="lazy" />)}</div>)}</div></section> : null;
    }
    if (b.type === 'social') {
      const list = (b.items ?? []).filter((x) => x.link && x.kind);
      return list.length ? <section className="hb hb-social">{b.title && <h2>{b.title}</h2>}<div>{list.map((x, i) => {
        const s = SOCIAL[x.kind!];
        return <a key={i} href={x.link} target="_blank" rel="noopener noreferrer" style={{ background: s.color }}><BrandIcon kind={x.kind!} size={30} className="hb-social-ic" />{s.label}</a>;
      })}</div></section> : null;
    }
    if (b.type === 'spotlight') {
      const p = products.find((x) => x.id === b.ids?.[0]) ?? [...products].sort((a, z) => z.sold - a.sold)[0];
      if (!p) return null;
      return (
        <section className="card hb hb-spot">
          <div className="hb-spot-img"><AppLogo image={p.image} template={p.template} name={p.name} size="xl" /></div>
          <div>{b.title && <small className="pill accent plain">{b.title}</small>}<h2>{p.name}</h2><p>{b.text || p.description}</p>
            <div className="hb-spot-buy">{p.from !== null && <b>{p.options.length > 1 && <small>เริ่ม </small>}{baht(p.from)}</b>}<Link href={to(`/p/${p.id}`)} className="btn primary lg">{b.label || 'ซื้อเลย'}</Link></div></div>
        </section>);
    }
    if (b.type === 'quote') return b.text ? <figure className={`hb hb-quote${b.align === 'left' ? '' : ' center'}`}><blockquote>{b.text}</blockquote>{b.title && <figcaption>— {b.title}</figcaption>}</figure> : null;
    if (b.type === 'linkcards') {
      const list = (b.items ?? []).filter((x) => x.q);
      return list.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-links" style={{ ['--cols' as string]: b.cols ?? 3 } as React.CSSProperties}>{list.map((x, i) => (
        <div key={i}>{go(x.link, 'card hb-link', <>{x.image && <img src={x.image} alt="" loading="lazy" />}<div><b>{x.q}</b>{x.a && <span>{x.a}</span>}</div><i aria-hidden>›</i></>)}</div>))}</div></section> : null;
    }

    if (b.type === 'catrows') {
      // หมวดหมู่แบบยาว: หมวดละแถบ — หัวหมวด (รูปปก / โลโก้ · ชื่อ · จำนวน · ดูทั้งหมด) + แถวสินค้า
      const pickCats = (b.cats?.length ? b.cats.filter((x) => cats.includes(x)) : cats);
      const lim = Math.min(24, Math.max(2, b.limit ?? 8));
      return pickCats.length ? <div className="hb hb-catrows">{pickCats.map((x) => {
        const list = products.filter((y) => y.category === x), p = list.find((y) => y.image) ?? list[0], img = catImgs.map[x];
        const href = `/?c=${encodeURIComponent(x)}#cat`;
        return (
          <section key={x} className="hb-catrow">
            <div className="hb-catrow-head">
              <span className="hb-catrow-ic">{img ? <img src={img} alt="" loading="lazy" /> : p ? <AppLogo image={p.image} template={p.template} name={p.name} /> : x.slice(0, 1)}</span>
              <div><h2>{x}</h2><small>{list.length} รายการ</small></div>
              <Link href={href} className="hb-catrow-all">ดูทั้งหมด →</Link>
            </div>
            <div className={b.variant === 'grid' ? 'grid' : 'hb-scroll'}>{list.slice(0, lim).map((y) => <Card key={y.id} p={y} />)}</div>
          </section>);
      })}</div> : null;
    }
    if (b.type === 'cats' && b.variant === 'cover') {
      return cats.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-catcards">{cats.map((x) => {
        const list = products.filter((y) => y.category === x), p = list.find((y) => y.image) ?? list[0];
        const href = `/?c=${encodeURIComponent(x)}#cat`, img = catImgs.map[x];
        return (
          <Link key={x} href={href} className="card hb-catcard">
            <div className="hb-catcard-img">{img ? <img src={img} alt={x} loading="lazy" /> : p ? <AppLogo image={p.image} template={p.template} name={p.name} size="xl" /> : <span>{x.slice(0, 1)}</span>}</div>
            <div className="hb-catcard-foot"><div><b>{x}</b><small>มีสินค้าทั้งหมด {list.length} รายการ</small></div><span className="hb-catcard-btn">ดูสินค้า</span></div>
          </Link>);
      })}</div></section> : null;
    }
    if (b.type === 'cats') {
      return cats.length ? <section className="hb">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}<div className="hb-cats">{cats.map((x) => {
        const p = products.find((y) => y.category === x);
        return <Link key={x} href={`/?c=${encodeURIComponent(x)}#cat`} className="card hb-cat">{p && <AppLogo image={p.image} template={p.template} name={p.name} />}<span>{x}</span></Link>;
      })}</div></section> : null;
    }
    if (b.type === 'gallery') {
      const pics = (b.items ?? []).filter((x) => x.image);
      return pics.length ? <div className={`hb hb-gallery c${b.cols ?? 3}`} style={{ ['--cols' as string]: Math.min(4, Math.max(1, b.cols ?? 3)) } as React.CSSProperties}>{pics.map((x, i) => <div key={i}>{go(x.link, 'hb-image', <img src={x.image} alt="" loading="lazy" />)}</div>)}</div> : null;
    }
    if (b.type === 'imgtext') return (
      <section className={`card hb hb-imgtext${b.flip ? ' flip' : ''}`}>
        {b.image && <img src={b.image} alt="" loading="lazy" />}
        <div>{b.title && <h2>{b.title}</h2>}{b.text && <p>{b.text}</p>}{b.label && b.link && go(b.link, 'btn primary', b.label)}</div>
      </section>);
    if (b.type === 'contact') {
      const links: { href: string; label: string; color?: string }[] = contacts.map((c) => ({ href: contactHref(c), label: c.label || CONTACT_KINDS[c.kind].label, color: CONTACT_KINDS[c.kind].color }));
      if (b.label && b.link) links.push({ href: b.link, label: b.label });
      return links.length ? <section className="card hb hb-contact">{b.title && <h2>{b.title}</h2>}{b.text && <p>{b.text}</p>}<div>{links.map((l, i) => <a key={i} href={l.href} target="_blank" rel="noopener noreferrer" className="btn lg" style={l.color ? { background: l.color, borderColor: l.color, color: '#fff' } : undefined}>{l.label}</a>)}</div></section> : null;
    }
    if (b.type === 'faq') {
      const qa = (b.items ?? []).filter((x) => x.q);
      return qa.length ? <section className="hb hb-faq">{b.title && <div className="sec-head"><h2>{b.title}</h2></div>}{qa.map((x, i) => <details key={i} className="card"><summary>{x.q}</summary>{x.a && <p>{x.a}</p>}</details>)}</section> : null;
    }
    if (b.type === 'coupon') return b.code ? <CouponBox title={b.title} code={b.code} text={b.text} /> : null;
    if (b.type === 'countdown') return b.until ? <Countdown title={b.title} until={b.until} tone={b.tone} label={b.label} link={b.link} /> : null;
    return null;
  }
  /** กล่อง + สไตล์ที่ร้านปรับเอง (สี · ความมน · ขอบ · เงา) */
  function styled(b: Block): React.ReactNode {
    // หน้าตากล่องตามธีม (สไตล์รายกล่องที่เคยตั้งไว้ไม่ใช้แล้ว)
    return render(b);
  }
  // ลูกค้ากดหมวด / ค้นหา = หน้าหมวดเต็ม ๆ (หัวหมวด + รูปปก · ปุ่มหมวด · สินค้า) ไม่ดันหน้าแรกที่ร้านออกแบบไว้ลงไปข้างล่าง
  if (term || c) {
    const first = layout[0];
    const bar = topbar && first && (first.type === 'notice' || first.type === 'marquee') ? <div className="hb-row hb-topbar">{styled(first)}</div> : null;
    const img = c ? catImgs.map[c] : '';
    const lead = shown.find((p) => p.image) ?? shown[0];
    return (<>
      {bar}
      <section className="catpage" id="cat">
        {img && <div className="catpage-cover"><img src={img} alt={c} /></div>}
        <div className={`catpage-head${img ? ' has-img' : ''}`}>
          <nav className="catpage-crumb" aria-label="ตำแหน่ง"><Link href="/">หน้าแรก</Link><span aria-hidden>›</span><span>{c || 'ค้นหา'}</span></nav>
          <div className="catpage-title">
            {!img && lead && <span className="catpage-ic"><AppLogo image={lead.image} template={lead.template} name={lead.name} /></span>}
            <div><h1>{c || `ผลการค้นหา "${q}"`}</h1><small>{shown.length} รายการ{c && term ? ` · ค้นหา "${q}"` : ''}</small></div>
          </div>
        </div>
        {cats.length > 1 && (
          <div className="chips catpage-chips">
            <Link href="/" className="chip">หน้าแรก</Link>
            {cats.map((x) => <Link key={x} href={`/?c=${encodeURIComponent(x)}#cat`} className={`chip${x === c ? ' on' : ''}`}>{x}</Link>)}
          </div>
        )}
        {shown.length ? <div className="grid">{shown.map((p) => <Card key={p.id} p={p} />)}</div>
          : <div className="card catpage-empty"><p className="muted">{products.length ? 'ไม่พบสินค้าที่ค้นหา' : 'ร้านกำลังเตรียมสินค้า แวะมาใหม่เร็ว ๆ นี้นะ'}</p></div>}
        <div className="catpage-foot"><Link href="/" className="btn">← กลับหน้าแรก</Link></div>
      </section>
    </>);
  }
  // กล่องครึ่งแถวที่อยู่ติดกัน = จับคู่วางข้างกัน (จอคอม)
  const rows: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], n = blocks[i + 1];
    const half = (x?: Block) => !!x && !!x.half && HALF_OK.includes(x.type);
    if (half(b)) {
      const pair = half(n) ? [b, n!] : [b];
      if (pair.length === 2) i++;
      rows.push(<div key={b.id} className={`hb-pair${pair.length === 1 ? ' solo' : ''}`}>{pair.map((x) => <div key={x.id} className="hb-cell">{styled(x)}</div>)}</div>);
    } else {
      // แถบประกาศ / ตัวหนังสือวิ่ง เป็นกล่องแรก = ติดขอบบนเต็มความกว้าง (แบบแถบโปรโมชั่น)
      const top = topbar && i === 0 && (b.type === 'notice' || b.type === 'marquee');
      rows.push(<div key={b.id} className={`hb-row${top ? ' hb-topbar' : ''}`}>{styled(b)}</div>);
    }
  }

  return <>{rows}</>;
}
