import { db } from '@/lib/db';
import { can, featureMsg, limitMsg, limitOf } from '@/lib/plan';
import { shopSenders } from '@/lib/mail';
import { ownedThemes } from '@/lib/themes';
import { adminShop } from '@/lib/admin-page';
import { SettingsClient } from './SettingsClient';
import { parseFlow } from '@/lib/flow';
import { parseLayout, parseSysLayout, SYS_KEYS } from '@/lib/home-layout';
import { loadProducts } from '@/lib/catalog';
import { parseContacts } from '@/lib/contacts';
import { PUSH_EVENT_KEYS } from '@/lib/push-events';
import { shopDesign } from '@/lib/palette-server';
import { mergeCategories, shopCategories , categoryImages } from '@/lib/categories';

export default async function AdminSettings() {
  const shop = await adminShop('settings');
  if (!shop) return null;
  const d = db();
  const { data } = await d.from('shops').select('admin_username').eq('id', shop.id).single();
  // Discord (ยังไม่รัน 0009 = error → การ์ดแสดงคำเตือน) · ไม่ส่งลิงก์เต็มไปหน้าเว็บ แค่ 6 ตัวท้ายไว้ให้จำได้
  const ap = await d.from('shops').select('font, effect, loader, music_url').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0022 = error
  const fl = await d.from('shops').select('flow').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0062 = error
  const hv = await d.from('shops').select('hover_fx').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0059 = error
  const sm = await shopSenders(shop.id); // ยังไม่รัน 0021 = ready false · ยังไม่รัน 0067 = ช่องเดียว
  const pc = await d.from('shops').select('promo_cards').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0031 = error
  const hl = await d.from('shops').select('home_layout').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0034 = error
  const pl = await d.from('shops').select('page_layouts').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0060 = error
  const plMap = (pl.data?.page_layouts ?? {}) as Record<string, unknown>;
  const sys = { ready: !pl.error, map: Object.fromEntries(SYS_KEYS.map((k) => [k, parseSysLayout(plMap[k])])) };
  const sh = await d.from('shops').select('btn_radius, box_radius').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0041 = error
  const prods = await loadProducts(shop.id);
  const plist = prods.map((p) => ({ id: p.id, name: p.name, category: p.category, image: p.image, template: p.template, from: p.from, sold: p.sold }));
  const promoImgs = (Array.isArray(pc.data?.promo_cards) ? (pc.data.promo_cards as { image?: string }[]) : []).map((x) => x.image ?? '').filter(Boolean);
  const pg = await d.from('shop_pages').select('id, slug, title, in_menu, blocks').eq('shop_id', shop.id).order('sort').order('created_at'); // ยังไม่รัน 0035 = error
  const pages = { ready: !pg.error, list: ((pg.data ?? []) as { id: string; slug: string; title: string; in_menu: boolean; blocks: unknown }[]).map((x) => ({ ...x, blocks: Array.isArray(x.blocks) && x.blocks.length ? parseLayout(x.blocks) : [] })) };
  // คนเพิ่งซื้อจริง 20 คนล่าสุด (+ รูปโปรไฟล์) ให้ตัวอย่างการ์ดกิจกรรมในหน้าจัดร้าน · ยังไม่รัน 0043 = ไม่มีรูป
  type RR = { paid_at: string; customer_id: string | null; shop_customers: { username: string } | null; shop_order_items: { name: string }[] };
  const ro = await d.from('shop_orders').select('paid_at, customer_id, shop_customers(username), shop_order_items(name)').eq('shop_id', shop.id).not('paid_at', 'is', null).order('paid_at', { ascending: false }).limit(20);
  const rr = (ro.data ?? []) as unknown as RR[];
  const cids = [...new Set(rr.map((r) => r.customer_id).filter((x): x is string => !!x))];
  const avq = cids.length ? await d.from('shop_customers').select('id, avatar_url').in('id', cids).not('avatar_url', 'is', null) : { data: [] };
  const pics = new Map(((avq.data ?? []) as { id: string; avatar_url: string }[]).map((x) => [x.id, x.avatar_url]));
  const recent = rr.map((r) => {
    const u = r.shop_customers?.username ?? '';
    const items = r.shop_order_items.map((x) => x.name);
    const m = Math.max(1, Math.round((Date.now() - new Date(r.paid_at).getTime()) / 60_000));
    return {
      initial: (u[0] ?? '?').toUpperCase(), dots: u ? `${u[0]}${'•'.repeat(Math.min(10, Math.max(3, u.length - 1)))}` : 'ลูกค้า',
      name: `${items[0] ?? 'สินค้า'}${items.length > 1 ? ` + อีก ${items.length - 1}` : ''}`, avatar: (r.customer_id && pics.get(r.customer_id)) || '',
      when: m < 60 ? `${m} นาทีที่แล้ว` : m < 1440 ? `${Math.round(m / 60)} ชม.ที่แล้ว` : `${Math.round(m / 1440)} วันที่แล้ว`,
    };
  });
  const homeBackup = Array.isArray(plMap._home_backup) && (plMap._home_backup as unknown[]).length > 0;
  const layout = { sys, homeBackup, recent, pages, ready: !hl.error, blocks: parseLayout(hl.data?.home_layout), products: plist,
    catImages: (await categoryImages(shop.id)).map,
    design: await shopDesign(shop.id),
    categories: mergeCategories(await shopCategories(shop.id), plist.map((p) => p.category).filter(Boolean)).filter((c) => plist.some((p) => p.category === c)),
    shop: { name: shop.name, tagline: shop.tagline, banner: shop.banner_url ?? '', line: !!shop.line_url, facebook: !!shop.facebook_url }, promos: promoImgs };
  const ct = await d.from('shops').select('contact_links').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0037 = error
  const contacts = { ready: !ct.error, list: parseContacts(ct.data?.contact_links) };
  const ps = await d.from('shop_push_subs').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id); // ยังไม่รัน 0038 = error
  const pe = await d.from('shops').select('push_events').eq('id', shop.id).maybeSingle(); // ยังไม่รัน 0039 = error
  const push = { ready: !ps.error, devices: ps.count ?? 0, eventsReady: !pe.error, events: Array.isArray(pe.data?.push_events) ? (pe.data.push_events as string[]) : PUSH_EVENT_KEYS };
  const dc = await d.from('shops').select('discord_webhook, discord_events').eq('id', shop.id).maybeSingle();
  const discord = { ready: !dc.error, set: !!dc.data?.discord_webhook, hint: (dc.data?.discord_webhook ?? '').slice(-6), events: (dc.data?.discord_events as string[] | null) ?? ['order', 'manual', 'topup', 'stock', 'signup', 'report'] };
  const flow = { ready: !fl.error, value: parseFlow(fl.data?.flow), categories: layout.categories, pages: pages.list.map((x) => ({ slug: x.slug, title: x.title })) };
  return <SettingsClient flow={flow} shape={{ ready: !sh.error, btn: sh.data?.btn_radius ?? null, box: sh.data?.box_radius ?? null }} push={push} contacts={contacts} layout={layout} promos={{ ready: !pc.error, cards: Array.isArray(pc.data?.promo_cards) ? (pc.data.promo_cards as { image: string; link: string }[]) : [] }} initial={{ name: shop.name, tagline: shop.tagline, logo_url: shop.logo_url, accent: shop.accent, line_url: shop.line_url, announcement: shop.announcement,
    promptpay_id: shop.promptpay_id, receiver_name: shop.receiver_name }}
    look={{ facebook_url: shop.facebook_url, banner_url: shop.banner_url, banner_link: shop.banner_link, popup_text: shop.popup_text, popup_image: shop.popup_image, popup_link: shop.popup_link, bg_style: shop.bg_style, bg_image: shop.bg_image, bg_color: shop.bg_color ?? '', card_style: shop.card_style ?? 'white' }} theme={shop.theme ?? 'modern'} owned={ownedThemes(shop.plan, shop.themes_owned)} slug={shop.slug} admin={data?.admin_username ?? 'admin'} discord={discord} mail={{ enabled: can(shop.plan, 'mail'), ready: sm.ready, multi: sm.multi, emails: sm.emails, limit: limitOf(shop.plan, 'mail_senders'), lockMsg: featureMsg('mail'), fullMsg: limitMsg(shop.plan, 'mail_senders') }}
    appearance={{ enabled: can(shop.plan, 'appearance'), ready: !ap.error, font: ap.data?.font ?? '', effect: ap.data?.effect ?? 'none', loader: ap.data?.loader ?? 'none', music_url: ap.data?.music_url ?? '', hover: hv.data?.hover_fx ?? 'theme', hoverReady: !hv.error }} />;
}
