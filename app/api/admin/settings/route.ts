import { NextResponse } from 'next/server';
import { z } from 'zod';
import { payTargetError } from '@/lib/thaiqr';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { adminKind, hashPassword } from '@/lib/auth';
import { canUseTheme, ownedThemes, themeOf } from '@/lib/themes';
import { themeLayout } from '@/lib/layout-templates';
import { can, featureMsg, overLimit, type Feature } from '@/lib/plan';
import { HEX, isAccent } from '@/lib/colors';
import { DISCORD_URL, postDiscord } from '@/lib/notify';
import { sendMail, shopSenders, shopSmtp, verifyGmail } from '@/lib/mail';
import { encConfigured, encrypt } from '@/lib/secret';
import { fontOf, isEffect, isLoader } from '@/lib/appearance';
import { isHoverFx } from '@/lib/hover-fx';
import { AFTER_RE } from '@/lib/flow';
import { parseMusic } from '@/lib/music';
import { CONTACTS_MAX, contactError, isContactKind } from '@/lib/contacts';
import { pushShop } from '@/lib/push';
import { PUSH_EVENT_KEYS, type PushEvent } from '@/lib/push-events';
import { BLOCK_INFO, BUILTIN, HEX6, RICH_KEYS, type RichGrid, ITEMS_MAX, LAYOUT_MAX, PAGES_MAX, PAGE_SLUG, SOCIAL, youtubeId, type BlockType, type SocialKind, SYS_KEYS } from '@/lib/home-layout';
import { audited } from '@/lib/audit';

const https = (max: number) => z.string().trim().max(max).refine((u) => !u || /^https:\/\//.test(u), 'ลิงก์ต้องขึ้นต้นด้วย https://');
/** ลิงก์ในร้าน (/p/...) หรือ https:// */
const link = z.string().trim().max(300).refine((u) => !u || /^https:\/\//.test(u) || /^\/(?!\/)/.test(u), 'ลิงก์ต้องขึ้นต้นด้วย https:// หรือ / (หน้าในร้าน)');
const color = z.string().trim().refine((c) => !c || HEX6.test(c), 'สีไม่ถูกต้อง').optional();
/** กล่องหน้าแรก 1 กล่อง (เก็บเฉพาะช่องที่รู้จัก) */
const block = z.object({
  id: z.string().regex(/^[a-z0-9]{1,24}$/), type: z.enum(Object.keys(BLOCK_INFO) as [BlockType, ...BlockType[]]), on: z.boolean(), half: z.boolean().optional(), every: z.enum(['top', 'bottom']).optional(),
  title: z.string().trim().max(80).optional(), text: z.string().trim().max(1000).optional(), image: https(500).optional(), link: link.optional(), label: z.string().trim().max(40).optional(),
  pick: z.enum(['best', 'cat', 'ids']).optional(), category: z.string().trim().max(60).optional(), ids: z.array(z.string().uuid()).max(24).optional(), limit: z.number().int().min(1).max(24).optional(),
  tone: z.enum(['accent', 'ok', 'warn', 'info', 'dark']).optional(), align: z.enum(['left', 'center']).optional(), size: z.enum(['s', 'm', 'l']).optional(),
  video: z.string().trim().max(300).refine((u) => !u || !!youtubeId(u), 'ลิงก์ YouTube ไม่ถูกต้อง').optional(),
  items: z.array(z.object({ image: https(500).optional(), link: link.optional(), q: z.string().trim().max(200).optional(), a: z.string().trim().max(1000).optional(),
    icon: z.string().trim().max(12).optional(), stars: z.number().int().min(1).max(5).optional(), kind: z.enum(Object.keys(SOCIAL) as [SocialKind, ...SocialKind[]]).optional(),
    src: z.enum(['manual', 'members', 'orders', 'sold', 'rating', 'reviews', 'ready', 'repeat']).optional() })).max(ITEMS_MAX).optional(),
  variant: z.enum(['grid', 'scroll', 'list', 'bar', 'feed', 'ticker', 'icon', 'cover']).optional(), badge: z.string().trim().max(30).optional(), minStars: z.number().int().min(1).max(5).optional(), events: z.enum(['all', 'buy', 'join']).optional(),
  style: z.object({
    bg: color, fg: color, accent: color, card: color,
    radius: z.number().int().min(0).max(48).optional(), pad: z.number().int().min(0).max(64).optional(),
    border: z.enum(['none', 'line', 'accent']).optional(), shadow: z.enum(['none', 'soft', 'strong']).optional(),
  }).optional(),
  cols: z.number().int().min(1).max(4).optional(), flip: z.boolean().optional(), grid: z.enum(RICH_KEYS as [RichGrid, ...RichGrid[]]).optional(), ratio: z.number().int().min(15).max(150).optional(), cats: z.array(z.string().trim().min(1).max(30)).max(40).optional(),
  period: z.enum(['week', 'month', 'all']).optional(), hideAmount: z.boolean().optional(),
  sort: z.enum(['shop', 'best', 'low', 'high']).optional(), noChips: z.boolean().optional(), noCount: z.boolean().optional(),
  code: z.string().trim().max(40).optional(), until: z.string().regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, 'วันเวลาไม่ถูกต้อง').optional(),
});
const pageTitle = z.string().trim().min(1, 'ใส่ชื่อหน้า').max(60);
const pageSlug = z.string().trim().toLowerCase().regex(PAGE_SLUG, 'ลิงก์หน้าใช้ a-z 0-9 และ - (ยาวไม่เกิน 40 ตัว)');
const hexOpt = z.string().trim().refine((c) => !c || HEX6.test(c), 'สีไม่ถูกต้อง').optional();
/** โทนสีทั้งร้าน + หัวเว็บ / ท้ายเว็บ (0056) */
const design = z.object({
  action: z.literal('design'),
  palette: z.object({ accent: hexOpt, accent2: hexOpt, bg: hexOpt, surface: hexOpt, text: hexOpt, head: hexOpt }),
  frame: z.object({ logo: z.enum(['left', 'center']).optional(), search: z.boolean().optional(), footer: z.string().trim().max(300).optional(), footerLinks: z.boolean().optional(), tabbar: z.boolean().optional(), catnav: z.boolean().optional(), modeToggle: z.boolean().optional(), logoH: z.number().int().min(32).max(160).optional(), card: z.enum(['classic', 'shop', 'row', 'poster', 'tile', 'big']).optional(), tag: z.enum(['box', 'ribbon', 'pill', 'none']).optional() }),
});
const schema = z.discriminatedUnion('action', [
  design,
  z.object({ action: z.literal('logo_size'), logoH: z.number().int().min(32).max(160).nullable() }),
  z.object({
    action: z.literal('shop'),
    name: z.string().trim().min(1, 'ใส่ชื่อร้าน').max(40), tagline: z.string().trim().max(60), logo_url: https(500),
    accent: z.string().trim().toLowerCase().refine(isAccent, 'สีร้านไม่ถูกต้อง'), line_url: https(200), announcement: z.string().trim().max(120),
    promptpay_id: z.string().trim().max(512).superRefine((v, ctx) => { const e = payTargetError(v); if (e) ctx.addIssue({ code: 'custom', message: e }); }),
    receiver_name: z.string().trim().max(200),
  }),
  z.object({
    action: z.literal('look'),
    facebook_url: https(200), banner_url: https(500), banner_link: link,
    popup_text: z.string().trim().max(300), popup_image: https(500), popup_link: link,
    bg_style: z.enum(['default', 'plain', 'aurora', 'dots', 'image', 'color']), bg_image: https(500),
    bg_color: z.string().trim().toLowerCase().refine((c) => !c || HEX.test(c), 'สีพื้นหลังไม่ถูกต้อง'),
    card_style: z.enum(['white', 'tint', 'glass']),
  }),
  z.object({ action: z.literal('theme'), theme: z.string().max(20), layout: z.boolean().default(true) }),
  z.object({ action: z.literal('restore_home') }),
  // Discord: url ว่าง = ไม่เปลี่ยนลิงก์เดิม (หน้าเว็บไม่ได้รับลิงก์เต็มกลับไป) · clear = ล้างลิงก์
  z.object({
    action: z.literal('discord'), url: z.string().trim().max(300).refine((u) => !u || DISCORD_URL.test(u), 'ลิงก์ Webhook ต้องเป็น https://discord.com/api/webhooks/...'),
    clear: z.boolean().default(false), events: z.array(z.enum(['order', 'manual', 'topup', 'stock', 'signup', 'report', 'daily'])).max(7),
  }),
  z.object({ action: z.literal('discord_test') }),
  // Gmail ของร้าน: ลองล็อกอินก่อนบันทึก · App Password ไม่ส่งกลับหน้าเว็บ
  z.object({ action: z.literal('mail'), email: z.string().trim().toLowerCase().email('อีเมลไม่ถูกต้อง').max(120), app_password: z.string().max(40) }),
  z.object({ action: z.literal('mail_off'), email: z.string().trim().toLowerCase().max(120).optional() }), // ไม่ส่ง email = เลิกทุกบัญชี
  z.object({
    action: z.literal('appearance'), font: z.string().max(20).refine((k) => !k || !!fontOf(k), 'ไม่มีฟอนต์นี้'), effect: z.string().refine(isEffect, 'ไม่มีเอฟเฟกต์นี้'),
    loader: z.string().refine(isLoader, 'ไม่มีเอฟเฟกต์นี้'), music_url: z.string().trim().max(500).refine((u) => !u || !!parseMusic(u), 'ลิงก์เพลงไม่ถูกต้อง'),
  }),
  // ความมนของปุ่ม / กล่องทั้งร้าน (null = ตามธีม)
  z.object({ action: z.literal('shape'), btn_radius: z.number().int().min(0).max(99).nullable(), box_radius: z.number().int().min(0).max(48).nullable() }),
  // เอฟเฟกต์ตอนชี้เมาส์ที่กล่อง (lib/hover-fx.ts)
  z.object({ action: z.literal('hover'), hover_fx: z.string().refine(isHoverFx, 'ไม่มีเอฟเฟกต์นี้') }),
  // ขั้นตอนสมัคร · สั่งซื้อ (lib/flow.ts)
  z.object({ action: z.literal('flow'), guest: z.boolean(), contact: z.enum(['off', 'optional', 'required']), email: z.enum(['off', 'optional', 'required']),
    after: z.string().max(200).refine((v) => AFTER_RE.test(v), 'หน้าหลังล็อกอินไม่ถูกต้อง') }),
  z.object({ action: z.literal('mail_test'), email: z.string().trim().toLowerCase().max(120).optional() }),
  // กล่องรูปใต้รูปหน้าแรก (สูงสุด 8 · [] = ไม่แสดง)
  z.object({ action: z.literal('promos'), cards: z.array(z.object({ image: https(500).refine(Boolean, 'ใส่รูปก่อน'), link })).max(8) }),
  // จัดหน้าแรก ([] = กลับเป็นแบบเดิม) · กล่องของระบบมีได้อย่างละ 1
  z.object({ action: z.literal('layout'), page_id: z.string().uuid().optional(), sys_page: z.enum(SYS_KEYS).optional(), blocks: z.array(block).max(LAYOUT_MAX)
    .refine((a) => BUILTIN.every((t) => a.filter((x) => x.type === t).length <= 1), 'กล่องของระบบใส่ได้อย่างละ 1 กล่อง')
    .refine((a) => new Set(a.map((x) => x.id)).size === a.length, 'รหัสกล่องซ้ำ') }),
  // หน้าเพิ่มเติม (/s/ชื่อ)
  z.object({ action: z.literal('page_create'), title: pageTitle, slug: pageSlug }),
  z.object({ action: z.literal('page_update'), id: z.string().uuid(), title: pageTitle, slug: pageSlug, in_menu: z.boolean() }),
  z.object({ action: z.literal('page_delete'), id: z.string().uuid() }),
  // เหตุการณ์ที่ระบบแจ้งลูกค้าเอง
  z.object({ action: z.literal('push_events'), events: z.array(z.enum(PUSH_EVENT_KEYS as [PushEvent, ...PushEvent[]])).max(PUSH_EVENT_KEYS.length) }),
  // ส่งแจ้งเตือนถึงลูกค้าที่เปิดรับในแอปร้าน
  z.object({ action: z.literal('push_all'), title: z.string().trim().min(1, 'ใส่หัวข้อ').max(60), body: z.string().trim().min(1, 'ใส่ข้อความ').max(160), url: z.string().trim().max(300).refine((u) => !u || /^\/(?!\/)/.test(u), 'ลิงก์ต้องเป็นหน้าในร้าน ขึ้นต้นด้วย /').default('/') }),
  // ช่องทางติดต่อร้าน (หลายลิงก์ หลายแอป)
  z.object({ action: z.literal('contacts'), links: z.array(z.object({
    kind: z.string().refine(isContactKind, 'ไม่มีแอปนี้'), url: z.string().trim().max(300),
    label: z.string().trim().max(40).default(''), note: z.string().trim().max(80).default(''),
  }).superRefine((c, ctx) => { const e = contactError(c); if (e) ctx.addIssue({ code: 'custom', message: e }); })).max(CONTACTS_MAX) }),
  z.object({ action: z.literal('admin'), username: z.string().trim().min(3, 'ชื่อผู้ดูแลอย่างน้อย 3 ตัว').max(40), password: z.string().min(8, 'รหัสผ่านอย่างน้อย 8 ตัว').max(72) }),
]);

async function handlePOST(req: Request) {
  const a = await requireAdmin('settings');
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  if (b.data.action === 'admin' && (await adminKind()) !== 'owner') return fail('เปลี่ยนบัญชีหลังบ้านได้เฉพาะเจ้าของร้าน', 403);
  const d = db();
  const need: Partial<Record<string, Feature>> = { appearance: 'appearance', mail: 'mail', mail_test: 'mail' };
  const f = need[b.data.action];
  if (f && !can(a.shop.plan, f)) return fail(featureMsg(f), 403);
  if (b.data.action === 'mail') {
    const pass = b.data.app_password.replace(/\s+/g, ''); // Google แสดงเป็นกลุ่มละ 4 ตัวคั่นเว้นวรรค
    if (!/^[a-zA-Z]{16}$/.test(pass)) return fail('App Password ต้องเป็นตัวอักษร 16 ตัว');
    if (!encConfigured()) return fail('ระบบยังไม่พร้อมเก็บรหัส (ยังไม่ได้ตั้ง ENC_KEY)', 503);
    const have = await shopSenders(a.shop.id);
    const isNew = !have.emails.includes(b.data.email);
    // ยังไม่รัน 0067 = มีได้ช่องเดียว (บันทึกทับ) · รันแล้ว = เพิ่มได้ตามแพ็ก
    if (isNew && have.multi) { const over = overLimit(a.shop.plan, 'mail_senders', have.emails.length); if (over) return fail(over, 403); }
    const bad = await verifyGmail({ user: b.data.email, pass });
    if (bad) return fail(bad);
    if (have.multi) {
      const { error } = await d.from('shop_mail_senders').upsert({ shop_id: a.shop.id, email: b.data.email, pass_enc: encrypt(pass) }, { onConflict: 'shop_id,email' });
      if (error) return fail('บันทึกไม่สำเร็จ', 500);
      return NextResponse.json({ ok: true });
    }
    const { error } = await d.from('shops').update({ smtp_user: b.data.email, smtp_pass_enc: encrypt(pass) }).eq('id', a.shop.id);
    return error ? fail(/smtp_/.test(error.message) ? 'ยังไม่ได้รัน SQL 0021_shop_mail.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'flow') {
    const { action: _a, ...flow } = b.data;
    const { error } = await d.from('shops').update({ flow }).eq('id', a.shop.id);
    return error ? fail(/flow/.test(error.message) ? 'ยังไม่ได้รัน SQL 0062_shop_flow.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'hover') {
    const { error } = await d.from('shops').update({ hover_fx: b.data.hover_fx }).eq('id', a.shop.id);
    return error ? fail(/hover_fx/.test(error.message) ? 'ยังไม่ได้รัน SQL 0059_hover_fx.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'appearance') {
    const { action: _a, ...upd } = b.data;
    const { error } = await d.from('shops').update(upd).eq('id', a.shop.id);
    return error ? fail(/font|effect|loader|music/.test(error.message) ? 'ยังไม่ได้รัน SQL 0022_shop_appearance.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'shape') {
    const { error } = await d.from('shops').update({ btn_radius: b.data.btn_radius, box_radius: b.data.box_radius }).eq('id', a.shop.id);
    return error ? fail(/radius/.test(error.message) ? 'ยังไม่ได้รัน SQL 0041_shop_radius.sql (ความมนยังไม่ถูกบันทึก)' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'mail_off') {
    const one = b.data.email;
    const del = d.from('shop_mail_senders').delete().eq('shop_id', a.shop.id);
    await (one ? del.eq('email', one) : del); // ยังไม่รัน 0067 = ตารางไม่มี ข้ามได้
    // ช่องเดิมใน shops: ล้างเมื่อเลิกทุกบัญชี หรือบัญชีที่เลิกคือบัญชีเดิม
    const legacy = d.from('shops').update({ smtp_user: '', smtp_pass_enc: '' }).eq('id', a.shop.id);
    const { error } = await (one ? legacy.eq('smtp_user', one) : legacy);
    return error ? fail('บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'mail_test') {
    const smtp = await shopSmtp(a.shop.id, b.data.email);
    if (!smtp) return fail('ยังไม่ได้เชื่อม Gmail');
    // ส่งเข้า Gmail ของร้านเองเท่านั้น (กันถูกใช้ยิงอีเมลหาคนอื่น)
    const ok = await sendMail({ to: smtp.user, fromName: a.shop.name, smtp, subject: `${a.shop.name}: ทดสอบอีเมลแจ้งเตือน`, text: 'ระบบแจ้งลูกค้าทางอีเมลของร้านพร้อมใช้งานแล้ว', html: '<p>ระบบแจ้งลูกค้าทางอีเมลของร้านพร้อมใช้งานแล้ว</p>' });
    return ok ? NextResponse.json({ ok: true }) : fail('ส่งไม่สำเร็จ ตรวจ App Password อีกครั้ง', 502);
  }
  if (b.data.action === 'discord') {
    const upd: Record<string, unknown> = { discord_events: b.data.events };
    if (b.data.clear) upd.discord_webhook = '';
    else if (b.data.url) upd.discord_webhook = b.data.url;
    const { error } = await d.from('shops').update(upd).eq('id', a.shop.id);
    return error ? fail(error.message.includes('discord') ? 'ยังไม่ได้รัน SQL 0009_discord_notify.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'discord_test') {
    const { data } = await d.from('shops').select('discord_webhook').eq('id', a.shop.id).maybeSingle();
    if (!data?.discord_webhook) return fail('ยังไม่ได้ใส่ลิงก์ Webhook');
    const r = await postDiscord(data.discord_webhook, a.shop.name, [{ title: '✅ ทดสอบการแจ้งเตือน', description: 'ร้านเชื่อมกับ Discord สำเร็จ ออเดอร์ใหม่จะเด้งเข้าห้องนี้', color: 0x22c55e }]);
    return r.ok ? NextResponse.json({ ok: true }) : fail(r.error ?? 'ส่งไม่สำเร็จ', 502);
  }
  if (b.data.action === 'theme') {
    if (!canUseTheme(b.data.theme, ownedThemes(a.shop.plan, a.shop.themes_owned))) return fail('ธีมนี้ต้องปลดล็อกที่ sysrent.shop ก่อน', 403);
    // เปลี่ยนธีม = หน้าตากลับเป็นแบบของธีมทั้งหมด: พื้นหลัง · สีร้าน (สีแนะนำของธีม) · โทนสีที่ตั้งเอง · ความมนปุ่ม/กล่อง
    // (รูปพื้นหลังที่อัปไว้ยังเก็บอยู่ เลือกกลับได้)
    const t = themeOf(b.data.theme);
    const { error } = await d.from('shops').update({ theme: b.data.theme, bg_style: 'default', ...(t ? { accent: t.accent } : {}) }).eq('id', a.shop.id);
    if (error) return fail('บันทึกไม่สำเร็จ', 500);
    await d.from('shops').update({ palette: {} }).eq('id', a.shop.id).then(() => {}, () => {}); // ยังไม่รัน 0056 = ข้าม
    await d.from('shops').update({ btn_radius: null, box_radius: null }).eq('id', a.shop.id).then(() => {}, () => {}); // ยังไม่รัน 0041 = ข้าม
    // จัดหน้าแรกตามธีม · หน้าแรกเดิมสำรองไว้ใน page_layouts._home_backup (กดกู้คืนได้ที่หน้าจัดหน้าร้าน)
    const tpl = b.data.layout ? themeLayout(b.data.theme) : undefined;
    if (tpl) {
      const cur = await d.from('shops').select('home_layout, page_layouts').eq('id', a.shop.id).maybeSingle();
      if (!cur.error && Array.isArray(cur.data?.home_layout) && cur.data.home_layout.length) {
        const pl = { ...((cur.data.page_layouts ?? {}) as Record<string, unknown>), _home_backup: cur.data.home_layout };
        await d.from('shops').update({ page_layouts: pl }).eq('id', a.shop.id).then(() => {}, () => {}); // ยังไม่รัน 0060 = ไม่มีสำรอง
      }
      await d.from('shops').update({ home_layout: tpl.build() }).eq('id', a.shop.id).then(() => {}, () => {});
    }
    return NextResponse.json({ ok: true, layout: tpl?.name ?? null });
  }
  if (b.data.action === 'restore_home') {
    const cur = await d.from('shops').select('page_layouts').eq('id', a.shop.id).maybeSingle();
    const pl = (cur.data?.page_layouts ?? {}) as Record<string, unknown>;
    if (cur.error || !Array.isArray(pl._home_backup)) return fail('ไม่มีหน้าแรกเดิมให้กู้คืน', 404);
    const { error } = await d.from('shops').update({ home_layout: pl._home_backup }).eq('id', a.shop.id);
    return error ? fail('กู้คืนไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'promos') {
    const { error } = await d.from('shops').update({ promo_cards: b.data.cards }).eq('id', a.shop.id);
    return error ? fail(/promo_cards/.test(error.message) ? 'ยังไม่ได้รัน SQL 0031_shop_promo_cards.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'push_events') {
    const { error } = await d.from('shops').update({ push_events: [...new Set(b.data.events)] }).eq('id', a.shop.id);
    return error ? fail(/push_events/.test(error.message) ? 'ยังไม่ได้รัน SQL 0039_push_events.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'push_all') {
    const sent = await pushShop(a.shop.id, { title: b.data.title, body: b.data.body, url: b.data.url || '/', tag: 'promo' });
    return NextResponse.json({ ok: true, sent });
  }
  if (b.data.action === 'contacts') {
    const links = b.data.links;
    // LINE / Facebook ตัวแรก = ช่องเดิม (ส่วนอื่นของร้านที่ยังใช้ line_url / facebook_url)
    const line = links.find((c) => c.kind === 'line')?.url ?? '', facebook = links.find((c) => c.kind === 'facebook')?.url ?? '';
    const { error } = await d.from('shops').update({ contact_links: links, line_url: line, facebook_url: facebook }).eq('id', a.shop.id);
    return error ? fail(/contact_links/.test(error.message) ? 'ยังไม่ได้รัน SQL 0037_shop_contact_links.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'layout' && b.data.sys_page) {
    // หน้าของระบบ: ต้องมีกล่อง "เนื้อหาของหน้า" 1 กล่อง
    if (b.data.blocks.filter((x) => x.type === 'content').length !== 1) return fail('ต้องมีกล่อง "เนื้อหาของหน้า" 1 กล่อง');
    const cur = await d.from('shops').select('page_layouts').eq('id', a.shop.id).maybeSingle();
    if (cur.error) return fail(/page_layouts/.test(cur.error.message) ? 'ยังไม่ได้รัน SQL 0060_page_layouts.sql' : 'บันทึกไม่สำเร็จ', 500);
    const map = { ...((cur.data?.page_layouts ?? {}) as Record<string, unknown>), [b.data.sys_page]: b.data.blocks };
    const { error } = await d.from('shops').update({ page_layouts: map }).eq('id', a.shop.id);
    return error ? fail('บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'layout' && b.data.page_id) {
    const { data, error } = await d.from('shop_pages').update({ blocks: b.data.blocks, updated_at: new Date().toISOString() }).eq('id', b.data.page_id).eq('shop_id', a.shop.id).select('id');
    if (error) return fail(/shop_pages/.test(error.message) ? 'ยังไม่ได้รัน SQL 0035_shop_pages.sql' : 'บันทึกไม่สำเร็จ', 500);
    return data?.length ? NextResponse.json({ ok: true }) : fail('ไม่พบหน้านี้', 404);
  }
  if (b.data.action === 'page_create') {
    const { count } = await d.from('shop_pages').select('id', { count: 'exact', head: true }).eq('shop_id', a.shop.id);
    if ((count ?? 0) >= PAGES_MAX) return fail(`สร้างได้สูงสุด ${PAGES_MAX} หน้า`);
    const { data, error } = await d.from('shop_pages').insert({ shop_id: a.shop.id, title: b.data.title, slug: b.data.slug, sort: count ?? 0 }).select('id, slug, title, in_menu').single();
    if (error) return fail(error.code === '23505' ? 'ลิงก์หน้านี้มีอยู่แล้ว' : /shop_pages/.test(error.message) ? 'ยังไม่ได้รัน SQL 0035_shop_pages.sql' : 'สร้างหน้าไม่สำเร็จ', error.code === '23505' ? 409 : 500);
    return NextResponse.json({ ok: true, page: data });
  }
  if (b.data.action === 'page_update') {
    const { id, title, slug, in_menu } = b.data;
    const { data, error } = await d.from('shop_pages').update({ title, slug, in_menu, updated_at: new Date().toISOString() }).eq('id', id).eq('shop_id', a.shop.id).select('id');
    if (error) return fail(error.code === '23505' ? 'ลิงก์หน้านี้มีอยู่แล้ว' : 'บันทึกไม่สำเร็จ', error.code === '23505' ? 409 : 500);
    return data?.length ? NextResponse.json({ ok: true }) : fail('ไม่พบหน้านี้', 404);
  }
  if (b.data.action === 'page_delete') {
    const { error } = await d.from('shop_pages').delete().eq('id', b.data.id).eq('shop_id', a.shop.id);
    return error ? fail('ลบไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'logo_size') {
    // ปรับแค่ขนาดโลโก้ (แท็บข้อมูลร้าน) · ค่าอื่นของหัว/ท้ายเว็บคงเดิม
    const { data: cur, error: e1 } = await d.from('shops').select('site_frame').eq('id', a.shop.id).maybeSingle();
    if (e1) return fail(/site_frame/.test(e1.message) ? 'ยังไม่ได้รัน SQL 0056_shop_design.sql' : 'บันทึกไม่สำเร็จ', 500);
    const frame = { ...((cur?.site_frame as Record<string, unknown> | null) ?? {}) };
    if (b.data.logoH === null || b.data.logoH === 56) delete frame.logoH; else frame.logoH = b.data.logoH;
    const { error } = await d.from('shops').update({ site_frame: frame }).eq('id', a.shop.id);
    return error ? fail('บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'design') {
    const clean = Object.fromEntries(Object.entries(b.data.palette).filter(([, v]) => v));
    const { error } = await d.from('shops').update({ palette: clean, site_frame: b.data.frame }).eq('id', a.shop.id);
    return error ? fail(/palette|site_frame/.test(error.message) ? 'ยังไม่ได้รัน SQL 0056_shop_design.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'layout') {
    const { error } = await d.from('shops').update({ home_layout: b.data.blocks.length ? b.data.blocks : null }).eq('id', a.shop.id);
    return error ? fail(/home_layout/.test(error.message) ? 'ยังไม่ได้รัน SQL 0034_shop_home_layout.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  if (b.data.action === 'shop' || b.data.action === 'look') {
    const { action: _a, ...upd } = b.data;
    const { error } = await d.from('shops').update(upd).eq('id', a.shop.id);
    if (error) return fail('บันทึกไม่สำเร็จ', 500);
    return NextResponse.json({ ok: true });
  }
  await d.from('shops').update({ admin_username: b.data.username, admin_pass_hash: await hashPassword(b.data.password) }).eq('id', a.shop.id);
  // เปลี่ยนรหัสหลังบ้าน = ทุกเครื่องที่ล็อกอินหลังบ้านอยู่ต้องเข้าใหม่ (ยกเว้นลูกค้า)
  await d.from('shop_sessions').delete().eq('shop_id', a.shop.id).is('customer_id', null);
  return NextResponse.json({ ok: true });
}

export const POST = audited('ตั้งค่าร้าน', handlePOST);
