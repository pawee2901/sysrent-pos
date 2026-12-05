import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { shopCategories } from '@/lib/categories';
import { isPlain, markPlain, stripPlain } from '@/lib/fields';
import { can, overLimit } from '@/lib/plan';
import { after } from 'next/server';
import { pushItem } from '@/lib/push';
import { lineItemNotice } from '@/lib/line-shop';
import { sendItemMail } from '@/lib/customer-mail';
import type { Shop } from '@/lib/shop';
import { audited } from '@/lib/audit';

const SHORT_PLANS = [25, 15, 7, 3];
const httpsUrl = z.string().trim().max(500).refine((u) => /^https:\/\//.test(u), 'ลิงก์รูปต้องเป็น https');
const otpEmail = z.string().trim().toLowerCase().max(120).refine((e) => !e || /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(e), 'เมลรับ OTP ไม่ถูกต้อง');
const money = z.number().positive('ราคาต้องมากกว่า 0').max(1_000_000);
const opt = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'ใส่ชื่อแพ็กเกจ').max(60),
  price: money,
  compare_at: money.nullable().default(null),
  cost: z.number().min(0).max(1_000_000).nullable().default(null),
  duration_days: z.number().int().min(1).max(3650).nullable().default(null),
  agent_price: money.nullable().default(null), // ราคาตัวแทน (ร้าน Pro) · null = ตัวแทนซื้อราคาปกติ
  active: z.boolean().default(true),
  grp: z.string().trim().max(40).default(''), // ตัวคั่นกลุ่มแพ็กเกจ (ไม่บังคับ)
});
const prod = z.object({
  name: z.string().trim().min(1, 'ใส่ชื่อสินค้า').max(80),
  category: z.string().trim().max(30).default(''),
  description: z.string().max(3000).default(''),
  image: z.string().trim().max(500).refine((u) => !u || /^https:\/\//.test(u), 'ลิงก์รูปต้องเป็น https').default(''),
  template: z.string().trim().max(20).default(''),
  fulfillment: z.enum(['stock', 'slot', 'manual']),
  badge: z.string().trim().max(16).default(''),
  ask_info: z.string().trim().max(60).default(''),
  sort: z.number().int().min(-999).max(999).default(0),
  active: z.boolean().default(true),
  options: z.array(opt).min(1, 'ต้องมีอย่างน้อย 1 แพ็กเกจ').max(12),
  // พรีออเดอร์ (เฉพาะส่งอัตโนมัติ · เก็บแยก: ยังไม่รัน 0040 ก็บันทึกสินค้าได้)
  tier: z.enum(['', 'legendary', 'epic', 'rare', 'none']).default(''),
  stock_order: z.enum(['oldest', 'newest', 'random']).default('oldest'),
  preorder: z.boolean().default(false), preorder_note: z.string().trim().max(80).default(''), preorder_limit: z.number().int().min(1).max(99999).nullable().default(null),
});
const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('save'), id: z.string().uuid().optional(), data: prod }),
  z.object({ action: z.literal('toggle'), id: z.string().uuid(), active: z.boolean() }),
  z.object({ action: z.literal('delete'), id: z.string().uuid() }),
  // mode line = 1 บรรทัด 1 ชิ้น · block = ทั้งข้อความ 1 ชิ้น (หลายชิ้นคั่นด้วยบรรทัด ---) · repeat = เพิ่มชิ้นเดิมซ้ำ (เช่น ลิงก์เชิญทีมใช้ได้หลายคน)
  z.object({ action: z.literal('stock'), optionId: z.string().uuid(), text: z.string().min(1).max(200_000), mode: z.enum(['line', 'block']).default('line'), repeat: z.number().int().min(1).max(500).default(1), plain: z.boolean().default(false),
    // เมลรับ OTP (ปุ่มรับรหัส OTP): otp_emails = ทีละชิ้นตามลำดับใน text · otp_email = ใช้กับทุกชิ้นที่เพิ่มครั้งนี้ · '' = ชิ้นนั้นไม่มีปุ่ม
    otp_emails: z.array(otpEmail).max(2000).optional(), otp_email: otpEmail.optional() }),
  // แบ่งจอ: เพิ่มแพ็กเกจสั้น เมื่อบัญชีเหลือวันไม่พอขายแพ็กเกจที่มี · days = วันที่บัญชีเหลือ · ไม่ส่ง plans = ขอรายการพร้อมราคาแนะนำ · ส่ง plans = บันทึกตามราคาที่แอดมินยืนยัน
  z.object({ action: z.literal('short_plans'), id: z.string().uuid(), days: z.number().int().min(1).max(3650), plans: z.array(z.object({ days: z.number().int().min(1).max(3650), price: money })).min(1).max(12).optional() }),
  // usage_images / images = หลายรูป (ต้องรัน 0029) · usage_image = รูปวิธีใช้รูปเดียวแบบเดิม (0012)
  z.object({ action: z.literal('usage'), id: z.string().uuid(), usage: z.string().max(3000),
    usage_images: z.array(httpsUrl).max(20).optional(), images: z.array(httpsUrl).max(20).optional(), usage_image: z.string().trim().max(500).refine((u) => !u || /^https:\/\//.test(u), 'ลิงก์รูปต้องเป็น https').optional() }),
  // ปุ่มรับ OTP ในหน้าประวัติการซื้อ: app_id = แอป OTP ที่ปุ่มค้น · null = ปิดปุ่ม (ต้องรัน 0032)
  z.object({ action: z.literal('otp'), id: z.string().uuid(), app_id: z.string().uuid().nullable() }),
  // ฟอร์มส่งของของแพ็กเกจ: tpl มีช่อง {{0}} {{1}} … ตาม fields · null = ลบฟอร์ม (ต้องรัน 0046)
  // รายการในสต็อกที่ยังไม่ขาย · ลบ (= void ไม่ลบจริง) เฉพาะชิ้นที่ยังไม่ขาย
  // ขอ OTP ได้กี่ครั้งต่อออเดอร์ของแพ็กเกจนี้ (0 = ไม่จำกัด · ต้องรัน 0051)
  z.object({ action: z.literal('otp_limit'), optionId: z.string().uuid(), limit: z.number().int().min(0).max(100) }),
  z.object({ action: z.literal('stock_list'), optionId: z.string().uuid() }),
  z.object({ action: z.literal('stock_edit'), optionId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(500), content: z.string().max(4000) }),
  z.object({ action: z.literal('stock_delete'), optionId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(500) }),
  // ย้ายสต็อกที่ยังไม่ขายไปแพ็กเกจอื่น (สินค้าเดียวกัน หรือสินค้าอื่นของร้าน ที่ส่งอัตโนมัติ)
  z.object({ action: z.literal('stock_move'), optionId: z.string().uuid(), ids: z.array(z.string().uuid()).min(1).max(500), to: z.string().uuid() }),
  z.object({ action: z.literal('form'), optionId: z.string().uuid(), form: z.object({ tpl: z.string().min(1).max(4000), fields: z.array(z.string().trim().min(1).max(30)).min(1).max(12) }).nullable() }),
]);

/** จัดการสินค้า + แพ็กเกจ + เพิ่มสต็อก (ทุกคำสั่งตรวจว่าเป็นของร้านนี้) */
async function handlePOST(req: Request) {
  const a = await requireAdmin('products');
  if ('res' in a) return a.res;
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const d = db();
  const sid = a.shop.id;
  const own = async (id: string) => (await d.from('shop_products').select('id, fulfillment').eq('id', id).eq('shop_id', sid).maybeSingle()).data;
  const x = b.data;

  if (x.action === 'save') {
    const { options, preorder, preorder_note, preorder_limit, tier, stock_order, ...p } = x.data;
    let pid = x.id;
    const pre = { preorder: p.fulfillment === 'stock' && preorder, preorder_note, preorder_limit };
    let preDone = false;
    if (pid) {
      // เปลี่ยนวิธีส่งของได้ระหว่าง ส่งอัตโนมัติ ↔ สั่งทำ · แบ่งจอ (ระบบเดิม) เปลี่ยนเข้า/ออกไม่ได้
      const was = await own(pid);
      if (was && was.fulfillment !== p.fulfillment && (was.fulfillment === 'slot' || p.fulfillment === 'slot')) return fail('สินค้าแบบแบ่งจอเปลี่ยนวิธีส่งของไม่ได้');
      // ตรวจว่าเป็นสินค้าของร้าน + บันทึกในคำสั่งเดียว (รวมพรีออเดอร์ · ยังไม่รัน 0040 = บันทึกแยกด้านล่าง)
      let { data: upd, error } = await d.from('shop_products').update({ ...p, ...pre }).eq('id', pid).eq('shop_id', sid).select('id');
      if (error && /preorder/.test(error.message)) ({ data: upd, error } = await d.from('shop_products').update(p).eq('id', pid).eq('shop_id', sid).select('id'));
      else preDone = !error;
      if (error) return fail('บันทึกไม่สำเร็จ', 500);
      if (!upd?.length) return fail('ไม่พบสินค้า', 404);
    } else {
      const { count } = await d.from('shop_products').select('id', { count: 'exact', head: true }).eq('shop_id', sid);
      const over = overLimit(a.shop.plan, 'products', count ?? 0);
      if (over) return fail(over, 403);
      if ((count ?? 0) >= 200) return fail('ร้านมีสินค้าได้สูงสุด 200 รายการ');
      const { data, error } = await d.from('shop_products').insert({ ...p, shop_id: sid }).select('id').single();
      if (error || !data) return fail('สร้างสินค้าไม่สำเร็จ', 500);
      pid = data.id;
    }
    if (!preDone) {
      const { error: pe } = await d.from('shop_products').update(pre).eq('id', pid);
      if (pe && preorder) return fail(/preorder/.test(pe.message) ? 'บันทึกสินค้าแล้ว แต่ยังเปิดพรีออเดอร์ไม่ได้: รัน SQL 0040_preorder.sql ก่อน' : 'บันทึกพรีออเดอร์ไม่สำเร็จ', 500);
    }
    // ระดับไอเทม (คอลัมน์แยก · ยังไม่รัน 0061 = ข้าม แต่บอกร้านถ้าตั้งระดับไว้)
    const { error: te } = await d.from('shop_products').update({ tier }).eq('id', pid);
    if (te && tier) return fail(/tier/.test(te.message) ? 'บันทึกสินค้าแล้ว แต่ยังตั้งระดับไอเทมไม่ได้: รัน SQL 0061_product_tier.sql ก่อน' : 'บันทึกระดับไอเทมไม่สำเร็จ', 500);
    // ลำดับส่งของในสต็อก (คอลัมน์แยก · ยังไม่รัน 0064 = ข้าม แต่บอกร้านถ้าตั้งไว้ไม่ใช่ค่าเดิม)
    const { error: oe } = await d.from('shop_products').update({ stock_order }).eq('id', pid);
    if (oe && stock_order !== 'oldest') return fail(/stock_order/.test(oe.message) ? 'บันทึกสินค้าแล้ว แต่ยังตั้งลำดับส่งของไม่ได้: รัน SQL 0064_stock_order.sql ก่อน' : 'บันทึกลำดับส่งของไม่สำเร็จ', 500);
    // แพ็กเกจ: แก้ตัวเดิม / เพิ่มตัวใหม่ / ตัวที่หายไป = ลบ (ถ้ามีออเดอร์แล้วปิดขายแทน)
    const { data: cur } = await d.from('shop_options').select('id').eq('product_id', pid);
    const keep = new Set(options.filter((o) => o.id).map((o) => o.id!));
    // บันทึกทุกแพ็กเกจพร้อมกัน (เดิมทีละตัว = ช้าเมื่อมีหลายแพ็กเกจ)
    let grpErr = false;
    const agentRows = (await Promise.all(options.map(async (o, i) => {
      const row = { name: o.name, price: o.price, compare_at: o.compare_at, cost: o.cost, duration_days: o.duration_days, active: o.active, sort: i };
      let oid = o.id;
      if (o.id && (cur ?? []).some((c) => c.id === o.id)) await d.from('shop_options').update(row).eq('id', o.id);
      else oid = (await d.from('shop_options').insert({ ...row, product_id: pid }).select('id').single()).data?.id;
      if (oid) {
        // กลุ่ม (ตัวคั่น) · ยังไม่รัน 0069 = ข้ามถ้าไม่ได้ใส่กลุ่ม
        const { error: ge } = await d.from('shop_options').update({ grp: o.grp }).eq('id', oid);
        if (ge && o.grp) grpErr = true;
      }
      return oid ? { option_id: oid, agent_price: o.agent_price ?? null, price: o.price } : null;
    }))).filter((r): r is { option_id: string; agent_price: number | null; price: number } => !!r);
    // ราคาตัวแทน: มีค่า (และถูกกว่าราคาขาย) = บันทึก · ว่าง = ลบ (ตัวแทนซื้อราคาปกติ) · ยังไม่รัน 0016 = ข้าม
    const setAp = agentRows.filter((r) => r.agent_price !== null && r.agent_price < r.price);
    const clearAp = agentRows.filter((r) => !setAp.includes(r)).map((r) => r.option_id);
    await Promise.all([
      setAp.length ? d.from('shop_agent_prices').upsert(setAp.map((r) => ({ option_id: r.option_id, agent_price: r.agent_price }))) : null,
      clearAp.length ? d.from('shop_agent_prices').delete().in('option_id', clearAp) : null,
      ...(cur ?? []).filter((c) => !keep.has(c.id)).map(async (c) => {
        const { count } = await d.from('shop_order_items').select('id', { count: 'exact', head: true }).eq('option_id', c.id);
        if (count) await d.from('shop_options').update({ active: false }).eq('id', c.id);
        else await d.from('shop_options').delete().eq('id', c.id);
      }),
    ]);
    // หมวดใหม่ที่พิมพ์ตอนเพิ่มสินค้า → ใส่ท้ายรายการหมวดของร้านให้เอง
    if (p.category) {
      const list = await shopCategories(sid);
      if (!list.includes(p.category) && list.length < 40) await d.from('shops').update({ categories: [...list, p.category] }).eq('id', sid);
    }
    if (grpErr) return fail('บันทึกสินค้าแล้ว แต่ยังใส่ตัวคั่นกลุ่มแพ็กเกจไม่ได้: รัน SQL 0069_option_groups.sql ก่อน', 500);
    return NextResponse.json({ ok: true, id: pid });
  }

  if (x.action === 'toggle') {
    if (!(await own(x.id))) return fail('ไม่พบสินค้า', 404);
    await d.from('shop_products').update({ active: x.active }).eq('id', x.id);
    return NextResponse.json({ ok: true });
  }

  if (x.action === 'delete') {
    if (!(await own(x.id))) return fail('ไม่พบสินค้า', 404);
    const { count } = await d.from('shop_order_items').select('id', { count: 'exact', head: true }).eq('product_id', x.id);
    const { count: accs } = await d.from('shop_accounts').select('id', { count: 'exact', head: true }).eq('product_id', x.id);
    if (count || accs) {
      await d.from('shop_products').update({ active: false }).eq('id', x.id);
      return NextResponse.json({ ok: true, notice: 'สินค้านี้มีออเดอร์หรือบัญชีในคลังแล้ว จึงปิดขายแทนการลบ' });
    }
    await d.from('shop_products').delete().eq('id', x.id);
    return NextResponse.json({ ok: true });
  }

  if (x.action === 'short_plans') {
    const p = await own(x.id);
    if (!p) return fail('ไม่พบสินค้า', 404);
    if (p.fulfillment !== 'slot') return fail('เพิ่มแพ็กเกจสั้นอัตโนมัติได้เฉพาะสินค้าแบบแบ่งจอ');
    const { data: rows, error } = await d.from('shop_options').select('id, price, duration_days, sort, active').eq('product_id', x.id);
    if (error) return fail('บันทึกไม่สำเร็จ', 500);
    const opts = rows ?? [], len = (o: { duration_days: number | null }) => o.duration_days ?? 30; // ไม่ตั้งวัน = 30 เหมือนตอนขาย
    const base = opts.filter((o) => o.active).sort((a, b) => len(b) - len(a))[0];
    if (!base) return fail('ยังไม่มีแพ็กเกจที่เปิดขาย เพิ่มแพ็กเกจหลักที่หน้าสินค้าก่อน');

    const want = SHORT_PLANS.filter((n) => n < len(base));
    if (!want.some((n) => n <= x.days) && x.days < len(base)) want.push(x.days);
    // แพ็กเกจที่เคยปิดไว้เปิดกลับมาใช้ราคาเดิม · ที่เหลือสร้างใหม่ (ได้สูงสุด 12 แพ็กเกจเท่าหน้าสินค้า เก็บตัวสั้นไว้ก่อน)
    const missing = want.filter((n) => !opts.some((o) => len(o) === n));
    const reopen = opts.filter((o) => !o.active && want.includes(len(o)) && !opts.some((c) => c.active && len(c) === len(o)));
    const room = 12 - opts.length, fresh = room > 0 ? missing.slice(-room) : [];
    const lastSort = Math.max(0, ...opts.map((o) => o.sort));
    if (!x.plans) {
      const suggested = [...fresh.map((n) => ({ days: n, price: Math.max(1, Math.ceil((Number(base.price) * n) / len(base))) })), ...reopen.map((o) => ({ days: len(o), price: Number(o.price) }))].sort((a, b) => b.days - a.days);
      return NextResponse.json({ ok: true, plans: suggested });
    }
    // บันทึกเฉพาะแพ็กเกจที่ระบบเสนอ ด้วยราคาที่แอดมินยืนยัน
    const price = new Map(x.plans.map((o) => [o.days, o.price]));
    const rows2 = fresh.filter((n) => price.has(n)).map((n, i) => ({ product_id: x.id, name: `${n} วัน`, price: price.get(n)!, duration_days: n, sort: lastSort + i + 1, active: true }));
    const back = reopen.filter((o) => price.has(len(o)));
    for (const o of back) {
      const { error: e } = await d.from('shop_options').update({ active: true, price: price.get(len(o)) }).eq('id', o.id);
      if (e) return fail('บันทึกไม่สำเร็จ', 500);
    }
    if (rows2.length) {
      const { error: e } = await d.from('shop_options').insert(rows2);
      if (e) return fail('บันทึกไม่สำเร็จ', 500);
    }
    const added = [...rows2.map((o) => `${o.name} ฿${o.price}`), ...back.map((o) => `${len(o)} วัน ฿${price.get(len(o))}`)];
    return NextResponse.json({ ok: true, notice: added.length ? `เพิ่มแพ็กเกจแล้ว: ${added.join(' · ')}` : 'ไม่มีแพ็กเกจให้เพิ่ม' });
  }

  if (x.action === 'otp') {
    if (!(await own(x.id))) return fail('ไม่พบสินค้า', 404);
    if (x.app_id) {
      if (!can(a.shop.plan, 'otp')) return fail('ปุ่มรับ OTP ใช้ได้ในแพ็กเกจที่มีระบบค้นหา OTP', 403);
      const { data: app } = await d.from('shop_otp_apps').select('id').eq('id', x.app_id).eq('shop_id', sid).maybeSingle();
      if (!app) return fail('ไม่พบแอป OTP นี้', 404);
    }
    const { error } = await d.from('shop_products').update({ otp_app_id: x.app_id }).eq('id', x.id);
    return error ? fail(error.message.includes('otp_app_id') ? 'ยังไม่ได้รัน SQL 0032_product_otp_button.sql' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }

  if (x.action === 'usage') {
    if (!(await own(x.id))) return fail('ไม่พบสินค้า', 404);
    const upd: Record<string, unknown> = { usage: x.usage.trim() };
    if (x.usage_image !== undefined) upd.usage_image = x.usage_image;
    if (x.usage_images !== undefined) upd.usage_images = x.usage_images;
    if (x.images !== undefined) upd.images = x.images;
    const { error } = await d.from('shop_products').update(upd).eq('id', x.id);
    if (!error) return NextResponse.json({ ok: true });
    // เช็ก 0029 ก่อน: ชื่อ usage_images มีคำว่า usage_image อยู่ในตัว
    return fail(/usage_images|\bimages\b/.test(error.message) ? 'ยังไม่ได้รัน SQL 0029_product_images.sql' : error.message.includes('usage_image') ? 'ยังไม่ได้รัน SQL 0012_usage_image.sql' : error.message.includes('usage') ? 'ยังไม่ได้รัน SQL 0011_product_usage.sql' : 'บันทึกไม่สำเร็จ', 500);
  }

  if (x.action === 'otp_limit') {
    const { data: lo } = await d.from('shop_options').select('id, shop_products!inner(shop_id)').eq('id', x.optionId).eq('shop_products.shop_id', sid).maybeSingle();
    if (!lo) return fail('ไม่พบแพ็กเกจ', 404);
    const { error } = await d.from('shop_options').update({ otp_limit: x.limit }).eq('id', x.optionId);
    return error ? fail(/otp_limit/.test(error.message) ? 'ต้องรัน SQL 0051_otp_order_limit.sql ใน Supabase ก่อน' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }

  if (x.action === 'stock_list' || x.action === 'stock_delete' || x.action === 'stock_move' || x.action === 'stock_edit') {
    const { data: so } = await d.from('shop_options').select('id, shop_products!inner(shop_id)').eq('id', x.optionId).eq('shop_products.shop_id', sid).maybeSingle();
    if (!so) return fail('ไม่พบแพ็กเกจ', 404);
    if (x.action === 'stock_move') {
      if (x.to === x.optionId) return fail('เลือกแพ็กเกจปลายทางอื่น');
      const { data: to } = await d.from('shop_options').select('id, shop_products!inner(shop_id, fulfillment)').eq('id', x.to).eq('shop_products.shop_id', sid).maybeSingle();
      if (!to) return fail('ไม่พบแพ็กเกจปลายทาง', 404);
      if ((to.shop_products as unknown as { fulfillment: string }).fulfillment !== 'stock') return fail('ย้ายได้เฉพาะไปสินค้าแบบส่งอัตโนมัติ');
      const { data, error } = await d.from('shop_stock').update({ option_id: x.to }).eq('option_id', x.optionId).eq('status', 'available').in('id', x.ids).select('id');
      if (error) return fail('ย้ายไม่สำเร็จ', 500);
      const done = data?.length ? await fillPreorders(a.shop, x.to) : [];
      return NextResponse.json({ ok: true, moved: data?.length ?? 0, notice: `ย้ายแล้ว ${data?.length ?? 0} ชิ้น${done.length ? ` · ส่งให้ลูกค้าที่พรีออเดอร์ไว้ ${done.length} รายการ` : ''}` });
    }
    if (x.action === 'stock_edit') {
      // แก้ได้เฉพาะชิ้นที่ยังไม่ขาย · ชิ้นที่ตั้ง "ส่งตามที่พิมพ์" ไว้ คงแบบนั้นต่อ
      const c = x.content.replace(/\r\n/g, '\n').replace(/^\n+|\s+$/g, '');
      if (!c.trim()) return fail('ใส่ข้อมูลก่อน (อยากเอาออกให้กดลบ)');
      const { data: cur } = await d.from('shop_stock').select('id, content').eq('option_id', x.optionId).eq('status', 'available').in('id', x.ids);
      if (!cur?.length) return fail('ชิ้นนี้ขายไปแล้ว หรือถูกลบแล้ว', 404);
      const plainIds = cur.filter((r) => isPlain(String(r.content))).map((r) => r.id), rawIds = cur.filter((r) => !isPlain(String(r.content))).map((r) => r.id);
      const [e1, e2] = await Promise.all([
        plainIds.length ? d.from('shop_stock').update({ content: markPlain(c) }).in('id', plainIds).eq('status', 'available').then((r) => r.error) : null,
        rawIds.length ? d.from('shop_stock').update({ content: c }).in('id', rawIds).eq('status', 'available').then((r) => r.error) : null,
      ]);
      return e1 || e2 ? fail('แก้ไขไม่สำเร็จ', 500) : NextResponse.json({ ok: true, edited: cur.length });
    }
    if (x.action === 'stock_delete') {
      const { data, error } = await d.from('shop_stock').update({ status: 'void' }).eq('option_id', x.optionId).eq('status', 'available').in('id', x.ids).select('id');
      return error ? fail('ลบไม่สำเร็จ', 500) : NextResponse.json({ ok: true, removed: data?.length ?? 0 });
    }
    const { data, count, error } = await d.from('shop_stock').select('id, content, created_at', { count: 'exact' })
      .eq('option_id', x.optionId).eq('status', 'available').order('created_at').order('id').limit(500);
    if (error) return fail('โหลดสต็อกไม่สำเร็จ', 500);
    return NextResponse.json({ ok: true, total: count ?? 0, items: (data ?? []).map((it) => ({ id: it.id, created_at: it.created_at, content: stripPlain(String(it.content)).slice(0, 2000) })) });
  }

  if (x.action === 'form') {
    const { data: fo } = await d.from('shop_options').select('id, shop_products!inner(shop_id)').eq('id', x.optionId).eq('shop_products.shop_id', sid).maybeSingle();
    if (!fo) return fail('ไม่พบแพ็กเกจ', 404);
    if (x.form) {
      const used = [...x.form.tpl.matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      if (!used.length || used.some((n) => n >= x.form!.fields.length)) return fail('ฟอร์มไม่ถูกต้อง ลองแตะเลือกช่องใหม่');
    }
    const { error } = await d.from('shop_options').update({ delivery_form: x.form }).eq('id', x.optionId);
    return error ? fail(error.message.includes('delivery_form') ? 'ยังไม่ได้รัน SQL 0046_delivery_form.sql' : 'บันทึกฟอร์มไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }

  // เพิ่มสต็อก: ทีละบรรทัด (1 บรรทัด = 1 ชิ้น) หรือ 1 ชิ้นหลายบรรทัด (คั่นหลายชิ้นด้วยบรรทัด ---)
  const { data: o } = await d.from('shop_options').select('id, shop_products!inner(shop_id, fulfillment)').eq('id', x.optionId).eq('shop_products.shop_id', sid).maybeSingle();
  if (!o) return fail('ไม่พบแพ็กเกจ', 404);
  if ((o.shop_products as unknown as { fulfillment: string }).fulfillment !== 'stock') return fail('สินค้านี้ไม่ได้เป็นแบบส่งอัตโนมัติ');
  const t = x.text.replace(/\r\n/g, '\n').trim();
  const parts = x.mode === 'block' ? t.split(/^\s*-{3,}\s*$/m) : t.split('\n');
  // จับคู่ชิ้น ↔ เมลรับ OTP ก่อนตัดชิ้นซ้ำ (ซ้ำ = ใช้เมลของชิ้นแรก)
  const pairs = new Map<string, string>();
  parts.forEach((s, k) => {
    const c = (x.mode === 'block' ? s.replace(/^\n+|\s+$/g, '') : s.trim()).slice(0, 4000);
    if (c.trim() && !pairs.has(c)) pairs.set(c, x.otp_emails?.[k] || x.otp_email || '');
  });
  const uniq = [...pairs.keys()];
  const items = uniq.flatMap((c) => Array.from({ length: x.repeat ?? 1 }, () => c));
  if (!items.length) return fail('ไม่มีรายการให้เพิ่ม');
  if (items.length > 2000) return fail('เพิ่มได้ครั้งละไม่เกิน 2,000 ชิ้น');
  const withOtp = items.some((c) => pairs.get(c));
  const { error } = await d.from('shop_stock').insert(items.map((content) => ({ option_id: x.optionId, content: x.plain ? markPlain(content) : content, ...(withOtp ? { otp_email: pairs.get(content) || null } : {}) })));
  if (error) return fail(withOtp && error.message.includes('otp_email') ? 'ยังไม่ได้รัน SQL 0032_product_otp_button.sql (เมลรับ OTP)' : 'เพิ่มสต็อกไม่สำเร็จ', 500);
  const done = await fillPreorders(a.shop, x.optionId);
  return NextResponse.json({ ok: true, notice: `เพิ่มสต็อกแล้ว ${items.length} ชิ้น${done.length ? ` · ส่งให้ลูกค้าที่พรีออเดอร์ไว้ ${done.length} รายการ` : ''}` });
}

/** คิวพรีออเดอร์ของแพ็กเกจนี้ → ส่งของให้ตามลำดับ แล้วแจ้งลูกค้า (แอป · LINE · อีเมล) · คืน id รายการที่ส่งแล้ว */
async function fillPreorders(shop: Shop, optionId: string): Promise<string[]> {
  const d = db();
  const { data: filled } = await d.rpc('shop_fill_preorders', { p_option: optionId }); // ยังไม่รัน 0040 = error → ข้าม
  const done = ((filled ?? []) as unknown[]).map((v) => String(typeof v === 'object' && v ? Object.values(v)[0] : v));
  if (done.length) {
    after(async () => {
      for (const id of done) {
        await pushItem(shop, id, 'deliver').catch((e) => console.error('[push] preorder', e));
        const { data: it } = await d.from('shop_order_items').select('delivered').eq('id', id).maybeSingle();
        await lineItemNotice(shop, id, 'deliver', stripPlain(String(it?.delivered ?? ''))).catch((e) => console.error('[line] preorder', e));
        if (can(shop.plan, 'mail')) await sendItemMail(shop, id, 'deliver', '').catch((e) => console.error('[mail] preorder', e));
      }
    });
  }
  return done;
}

export const POST = audited('สินค้า', handlePOST);
