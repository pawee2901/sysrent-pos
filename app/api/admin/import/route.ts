import { NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { z } from 'zod';
import { db } from '@/lib/db';
import { body, fail, requireAdmin } from '@/lib/api';
import { hashPassword } from '@/lib/auth';
import { newLinkCode, renewAllowed } from '@/lib/renewals';
import { FIELDS, KINDS, type ImportKind } from '@/lib/import-fields';
import { buildXlsx } from '@/lib/xlsx';
import { audited } from '@/lib/audit';
import { featureMsg, overLimit } from '@/lib/plan';

export const maxDuration = 60;

const schema = z.object({
  kind: z.enum(['products', 'customers', 'renewals', 'orders']),
  first: z.number().int().min(1),   // เลขแถวในไฟล์ของแถวแรกในชุดนี้ (ไว้บอกว่าแถวไหนผิด)
  rows: z.array(z.record(z.string(), z.string().max(3000))).min(1).max(300),
  opts: z.object({
    active: z.boolean().default(false),                               // สินค้า: เปิดขายทันที
    fulfillment: z.enum(['manual', 'stock']).default('manual'),        // สินค้า: วิธีส่งของของสินค้าใหม่
    update_balance: z.boolean().default(false),                        // ลูกค้า: ชื่อซ้ำ → ตั้งยอดเงินตามไฟล์
    option_id: z.string().uuid().nullable().default(null),             // ต่อเมล: แพ็กเกจเมื่อหาในไฟล์ไม่เจอ
  }).default({ active: false, fulfillment: 'manual', update_balance: false, option_id: null }),
});

type Row = Record<string, string>;
type Res = { added: number; updated: number; skipped: number; errors: string[]; notes: string[] };

const num = (s: string | undefined) => {
  const v = Number(String(s ?? '').replace(/[฿,\s]|บาท/g, ''));
  return Number.isFinite(v) ? v : NaN;
};
const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** วันที่จากไฟล์: 2026-10-05 · 05/10/2026 · 05/10/2569 (พ.ศ.) · เลขวันที่ของ Excel · มีเวลาต่อท้ายได้ → ISO (เวลาไทย) */
function parseDate(s: string): Date | null {
  s = s.trim();
  if (!s) return null;
  if (/^\d{4,5}(\.\d+)?$/.test(s)) {           // เลขวันที่ของ Excel (นับจาก 1899-12-30)
    const v = Number(s);
    if (v > 20000 && v < 80000) return new Date(Math.round((v - 25569) * 86400000) - 7 * 3600000);
  }
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const hh = t ? Number(t[1]) : 0, mm = t ? Number(t[2]) : 0, ss = t?.[3] ? Number(t[3]) : 0;
  let y: number, m: number, d: number;
  let a = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (a) { y = +a[1]; m = +a[2]; d = +a[3]; }
  else if ((a = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { d = +a[1]; m = +a[2]; y = +a[3]; if (y < 100) y += y > 60 ? 2500 : 2000; }
  else { const x = new Date(s); return Number.isNaN(x.getTime()) ? null : x; }
  if (y > 2400) y -= 543;                       // พ.ศ. → ค.ศ.
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return null;
  return new Date(Date.UTC(y, m - 1, d, hh - 7, mm, ss));
}
const ymd = (x: Date) => new Date(x.getTime() + 7 * 3600000).toISOString().slice(0, 10);

/** ไฟล์ตัวอย่าง: Excel ไฟล์เดียว 4 ชีต (สินค้า · ลูกค้า · ต่อเมล · ออเดอร์) กรอกครบแล้วอัปครั้งเดียว */
export async function GET() {
  const a = await requireAdmin();
  if ('res' in a) return a.res;
  const file = buildXlsx(KINDS.map((k) => ({ name: k.l, rows: [FIELDS[k.k].map((f) => f.label), FIELDS[k.k].map((f) => f.eg)], widths: FIELDS[k.k].map(() => 22) })));
  return new Response(new Uint8Array(file), {
    headers: { 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Content-Disposition': `attachment; filename="import-template.xlsx"`, 'Cache-Control': 'no-store' },
  });
}

/** ย้ายข้อมูลจากเว็บเดิม (ไฟล์ Excel / CSV) — หน้าเว็บส่งมาทีละชุด ≤ 300 แถว */
async function handlePOST(req: Request) {
  const b = await body(req, schema);
  if ('res' in b) return b.res;
  const { kind, rows, first, opts } = b.data;
  const a = await requireAdmin(KINDS.find((k) => k.k === kind)!.perm);
  if ('res' in a) return a.res;
  if (kind === 'renewals' && !renewAllowed(a.shop.plan)) return fail(featureMsg('renewals'), 403);
  const res: Res = { added: 0, updated: 0, skipped: 0, errors: [], notes: [] };
  const err = (i: number, m: string) => { if (res.errors.length < 200) res.errors.push(`แถว ${first + i}: ${m}`); };
  try {
    const run: Record<ImportKind, () => Promise<void>> = {
      products: () => products(a.shop.id, a.shop.plan, rows, opts, res, err),
      customers: () => customers(a.shop.id, rows, opts, res, err),
      renewals: () => renewals(a.shop.id, a.shop.plan, rows, opts, res, err),
      orders: () => orders(a.shop.id, rows, res, err),
    };
    await run[kind]();
  } catch (e) {
    console.error('[import]', kind, e);
    return fail(e instanceof Error && e.message.startsWith('!') ? e.message.slice(1) : 'นำเข้าไม่สำเร็จ กรุณาลองใหม่', 500, { result: res });
  }
  return NextResponse.json({ ok: true, result: res });
}

type Err = (i: number, m: string) => void;
type Opts = z.infer<typeof schema>['opts'];

// ---------- สินค้า: แถวละแพ็กเกจ · ชื่อสินค้าเดียวกัน = สินค้าเดียว · มีอยู่แล้ว → เพิ่มเฉพาะแพ็กเกจที่ยังไม่มี
async function products(sid: string, plan: string, rows: Row[], opts: Opts, res: Res, err: Err) {
  const d = db();
  const { data: ps } = await d.from('shop_products').select('id, name, sort').eq('shop_id', sid);
  let have = (ps ?? []).length; // นับสินค้าตามแพ็ก
  const prod = new Map((ps ?? []).map((p) => [key(p.name), p.id as string]));
  let sort = Math.max(0, ...(ps ?? []).map((p) => Number(p.sort) || 0));
  const ids = [...prod.values()];
  const { data: os } = ids.length ? await d.from('shop_options').select('product_id, name, sort').in('product_id', ids) : { data: [] };
  const optSet = new Set((os ?? []).map((o) => `${o.product_id}|${key(o.name)}`));
  const optSort = new Map<string, number>();
  for (const o of os ?? []) optSort.set(o.product_id, Math.max(optSort.get(o.product_id) ?? 0, Number(o.sort) || 0));

  for (const [i, r] of rows.entries()) {
    const name = (r.name ?? '').trim().slice(0, 120);
    if (!name) { err(i, 'ไม่มีชื่อสินค้า'); continue; }
    const price = num(r.price);
    if (!(price > 0) || price > 1_000_000) { err(i, `ราคาไม่ถูกต้อง (${r.price || 'ว่าง'})`); continue; }
    const days = r.days ? Math.round(num(r.days)) : NaN;
    const oname = ((r.option ?? '').trim() || (days > 0 ? `${days} วัน` : 'ทั่วไป')).slice(0, 80);
    let pid = prod.get(key(name));
    if (!pid) {
      const over = overLimit(plan, 'products', have);
      if (over) { err(i, over); continue; }
      const img = (r.image ?? '').trim();
      const { data, error } = await d.from('shop_products').insert({
        shop_id: sid, name, category: (r.category ?? '').trim().slice(0, 40) || 'ทั่วไป', description: (r.description ?? '').trim().slice(0, 3000),
        image: /^https?:\/\/\S+$/i.test(img) ? img.slice(0, 500) : '', fulfillment: opts.fulfillment, active: opts.active, sort: ++sort,
      }).select('id').single();
      if (error) { err(i, 'เพิ่มสินค้าไม่สำเร็จ'); console.error('[import] product', error.message); continue; }
      pid = data.id as string;
      prod.set(key(name), pid);
      have++;
      res.added++;
    }
    const k = `${pid}|${key(oname)}`;
    if (optSet.has(k)) { res.skipped++; continue; }
    const cmp = num(r.compare_at), cost = num(r.cost);
    const s = (optSort.get(pid) ?? 0) + 1;
    const { error } = await d.from('shop_options').insert({
      product_id: pid, name: oname, price, compare_at: cmp > price ? cmp : null, cost: cost >= 0 && r.cost ? cost : null,
      duration_days: days > 0 && days < 10000 ? days : null, sort: s,
    });
    if (error) { err(i, 'เพิ่มแพ็กเกจไม่สำเร็จ'); console.error('[import] option', error.message); continue; }
    optSet.add(k); optSort.set(pid, s);
    res.updated++;
  }
  res.notes.push('นับ "เพิ่ม" = สินค้าใหม่ · "แพ็กเกจ" = แพ็กเกจที่เพิ่มเข้าไป · ข้าม = แพ็กเกจชื่อนี้มีอยู่แล้ว');
}

/** รหัสลูกค้าของเว็บเดิม (เช่น uuid) → ชื่อผู้ใช้ c + 8 ตัวแรก · ใช้ทั้งตอนนำเข้าลูกค้าและจับคู่ลูกค้าในออเดอร์ */
const oldIdUser = (s: string) => { const h = s.toLowerCase().replace(/[^a-z0-9]/g, ''); return h.length >= 4 ? 'c' + h.slice(0, 8) : ''; };

// ---------- ลูกค้า: ชื่อผู้ใช้ภาษาไทย / อักษรพิเศษ → แปลงให้เป็นชื่อที่ใช้ได้ (a-z 0-9 _)
async function customers(sid: string, rows: Row[], opts: Opts, res: Res, err: Err) {
  const d = db();
  const want = rows.map((r) => {
    const raw = (r.username ?? '').trim();
    const email = (r.email ?? '').trim().toLowerCase();
    const name = (r.name ?? '').trim();
    const contact = (r.contact ?? '').trim() || name;   // ไม่มีเบอร์ / LINE → เก็บชื่อที่แสดงไว้ในช่องติดต่อ ให้ค้นเจอในหน้าลูกค้า
    const oid = oldIdUser(r.old_id ?? '');
    const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20);
    let u = clean(raw);
    if (u.length < 3) u = clean(email.split('@')[0] ?? '');
    if (u.length < 3 && oid) u = oid;                   // ลูกค้าสมัครผ่าน LINE (ไม่มีชื่อผู้ใช้ / เมล) → ตั้งจากรหัสลูกค้าเดิม (นำเข้าซ้ำได้ ไม่ซ้ำ)
    if (u.length < 3) { const digits = (r.contact ?? '').replace(/\D/g, ''); u = digits.length >= 3 ? ('u' + digits).slice(0, 20) : ''; }
    if (u && u.length < 3) u = u.padEnd(3, '0');
    return { raw, u, email, contact };
  });
  const names = [...new Set(want.map((w) => w.u).filter(Boolean))];
  const { data: ex } = names.length ? await d.from('shop_customers').select('id, username, balance').eq('shop_id', sid).in('username', names) : { data: [] };
  const have = new Map((ex ?? []).map((c) => [c.username as string, c]));
  const renamed: string[] = [];
  for (const [i, w] of want.entries()) {
    const r = rows[i];
    if (!w.u && !w.email && !w.contact) { err(i, 'ไม่มีชื่อผู้ใช้ เมล เบอร์ ชื่อ หรือรหัสลูกค้า'); continue; }
    const bal = r.balance ? num(r.balance) : 0;
    if (!(bal >= 0) || bal > 10_000_000) { err(i, `ยอดเงินไม่ถูกต้อง (${r.balance})`); continue; }
    const old = w.u ? have.get(w.u) : undefined;
    if (old) {
      if (opts.update_balance && r.balance && Number(old.balance) !== bal) {
        const { error } = await d.from('shop_customers').update({ balance: bal }).eq('id', old.id).eq('shop_id', sid);
        if (error) { err(i, 'อัปเดตยอดเงินไม่สำเร็จ'); continue; }
        await d.from('shop_wallet_tx').insert({ shop_id: sid, customer_id: old.id, kind: 'adjust', amount: bal - Number(old.balance), balance_after: bal, note: 'ยอดยกมาจากเว็บเดิม' });
        old.balance = bal;
        res.updated++;
      } else res.skipped++;
      continue;
    }
    const pw = (r.password ?? '').trim();
    let u = w.u || 'u' + randomBytes(4).toString('hex');
    let id: string | null = null;
    for (let t = 0; t < 4 && !id; t++) {
      const { data, error } = await d.from('shop_customers').insert({
        shop_id: sid, username: u, contact: w.contact.slice(0, 60), email: w.email.slice(0, 120), balance: bal,
        pass_hash: pw.length >= 6 && pw.length <= 72 ? await hashPassword(pw) : `none$${randomBytes(12).toString('base64url')}`,
      }).select('id').single();
      if (!error) { id = data.id as string; break; }
      if (error.code !== '23505') { console.error('[import] customer', error.message); break; }
      u = (w.u || 'u').slice(0, 15) + '_' + randomBytes(2).toString('hex');   // ชื่อชนกัน → ต่อท้ายให้ไม่ซ้ำ
    }
    if (!id) { err(i, 'เพิ่มลูกค้าไม่สำเร็จ'); continue; }
    if (bal > 0) await d.from('shop_wallet_tx').insert({ shop_id: sid, customer_id: id, kind: 'adjust', amount: bal, balance_after: bal, note: 'ยอดยกมาจากเว็บเดิม' });
    if (u !== w.raw && renamed.length < 30) renamed.push(`${w.raw || w.email || w.contact} → @${u}`);
    have.set(u, { id, username: u, balance: bal });
    res.added++;
  }
  if (renamed.length) res.notes.push('ตั้งชื่อผู้ใช้ใหม่ให้ (ชื่อเดิมใช้ภาษาไทย / อักษรพิเศษ / ซ้ำ): ' + renamed.join(' · '));
  res.notes.push('ลูกค้าที่ไม่มีรหัสผ่านในไฟล์: ตั้งรหัสให้ได้ที่หน้าลูกค้า');
}

/** แพ็กเกจของร้านทั้งหมด → ค้นจากชื่อ "สินค้า · แพ็กเกจ" / ชื่อแพ็กเกจ / ชื่อสินค้า */
async function optionFinder(sid: string) {
  const { data } = await db().from('shop_options').select('id, name, cost, shop_products!inner(id, name, shop_id, fulfillment)').eq('shop_products.shop_id', sid);
  type O = { id: string; name: string; cost: number | null; shop_products: { id: string; name: string; fulfillment: string } };
  const all = (data ?? []) as unknown as O[];
  const full = new Map<string, O>(), byOpt = new Map<string, O>(), byProd = new Map<string, O>();
  for (const o of all) {
    full.set(key(`${o.shop_products.name} · ${o.name}`), o);
    full.set(key(`${o.shop_products.name} ${o.name}`), o);
    if (!byOpt.has(key(o.name))) byOpt.set(key(o.name), o);
    if (!byProd.has(key(o.shop_products.name))) byProd.set(key(o.shop_products.name), o);
  }
  return (prod: string, opt = '') => {
    const p = key(prod), o = key(opt);
    if (p && o) return full.get(`${p} · ${o}`) ?? full.get(`${p} ${o}`) ?? null;
    return full.get(p) ?? byProd.get(p) ?? byOpt.get(p) ?? null;
  };
}

// ---------- ต่อเมล: เมลที่มีรายการใช้งานอยู่แล้ว → ข้าม
async function renewals(sid: string, plan: string, rows: Row[], opts: Opts, res: Res, err: Err) {
  const d = db();
  const find = await optionFinder(sid);
  const { data: ex, error: e0 } = await d.from('shop_renewals').select('customer_email').eq('shop_id', sid).eq('status', 'active');
  if (e0) throw new Error('!ยังไม่ได้รัน 0028_shop_renewals.sql ใน Supabase');
  const have = new Set((ex ?? []).map((r) => key(r.customer_email)));
  let active = (ex ?? []).length; // นับลูกค้าต่อเมลตามแพ็ก
  let nopkg = 0;
  for (const [i, r] of rows.entries()) {
    const email = (r.email ?? '').trim().toLowerCase();
    if (email.length < 3 || email.length > 120) { err(i, 'ไม่มีเมลลูกค้า'); continue; }
    const exp = parseDate(r.expires ?? '');
    if (!exp) { err(i, `วันหมดอายุอ่านไม่ออก (${r.expires || 'ว่าง'}) — ใช้แบบ 2026-12-31 หรือ 31/12/2026`); continue; }
    if (have.has(key(email))) { res.skipped++; continue; }
    const over = overLimit(plan, 'renewals', active);
    if (over) { err(i, over); continue; }
    const opt = (r.package ? find(r.package)?.id : null) ?? opts.option_id;
    if (!opt) nopkg++;
    let done = false;
    for (let t = 0; t < 5 && !done; t++) {
      const { error } = await d.from('shop_renewals').insert({
        shop_id: sid, customer_email: email, fam_email: (r.fam ?? '').trim().toLowerCase().slice(0, 120), option_id: opt,
        expires_on: ymd(exp), note: (r.note ?? '').trim().slice(0, 300), link_code: newLinkCode(),
      });
      if (!error) done = true;
      else if (error.code !== '23505') { console.error('[import] renewal', error.message); break; }
    }
    if (!done) { err(i, 'เพิ่มไม่สำเร็จ'); continue; }
    have.add(key(email));
    active++;
    res.added++;
  }
  if (nopkg) res.notes.push(`${nopkg} รายการยังไม่มีแพ็กเกจ (หาชื่อในร้านไม่เจอ) — เลือกแพ็กเกจให้ที่หน้าต่อเมลก่อนส่งเตือน`);
  res.notes.push('รหัสผูกแชท LINE ของแต่ละรายการดูได้ที่หน้าต่อเมล');
}

/** ลูกค้า / สินค้าสำรองสำหรับออเดอร์เก่าที่หาในร้านไม่เจอ (ซ่อนไว้ ไม่โผล่หน้าร้าน) */
async function holder(sid: string) {
  const d = db();
  let { data: c } = await d.from('shop_customers').select('id').eq('shop_id', sid).eq('username', 'oldweb_import').maybeSingle();
  if (!c) c = (await d.from('shop_customers').insert({ shop_id: sid, username: 'oldweb_import', contact: 'ลูกค้าจากเว็บเดิม', blocked: true, pass_hash: `none$${randomBytes(12).toString('base64url')}` }).select('id').single()).data;
  let { data: p } = await d.from('shop_products').select('id').eq('shop_id', sid).eq('name', 'สินค้าจากเว็บเดิม').maybeSingle();
  if (!p) p = (await d.from('shop_products').insert({ shop_id: sid, name: 'สินค้าจากเว็บเดิม', category: 'ทั่วไป', fulfillment: 'manual', active: false, sort: 99999, description: 'ใช้เก็บออเดอร์เก่าที่ย้ายมาจากเว็บเดิม (ไม่แสดงหน้าร้าน)' }).select('id').single()).data;
  if (!c || !p) throw new Error('!เตรียมข้อมูลสำรองไม่สำเร็จ');
  let { data: o } = await d.from('shop_options').select('id').eq('product_id', p.id).limit(1).maybeSingle();
  if (!o) o = (await d.from('shop_options').insert({ product_id: p.id, name: 'รายการเดิม', price: 1, active: false }).select('id').single()).data;
  if (!o) throw new Error('!เตรียมข้อมูลสำรองไม่สำเร็จ');
  return { customer: c.id as string, product: p.id as string, option: o.id as string };
}

const STATUS: [RegExp, 'completed' | 'cancelled' | 'refunded'][] = [
  [/คืน|refund/i, 'refunded'],
  [/ยกเลิก|cancel|void|fail|ล้มเหลว|ไม่สำเร็จ|หมดเวลา|expired/i, 'cancelled'],
];

// ---------- ประวัติออเดอร์: เลขออเดอร์เดียวกัน = หลายรายการในออเดอร์เดียว · เลขที่มีในร้านแล้ว → ข้าม
async function orders(sid: string, rows: Row[], res: Res, err: Err) {
  const d = db();
  const find = await optionFinder(sid);
  const { data: cs } = await d.from('shop_customers').select('id, username, email, contact').eq('shop_id', sid).limit(50000);
  const cust = new Map<string, string>();
  for (const c of cs ?? []) for (const k of [c.username, c.email, c.contact]) if (k && !cust.has(key(k))) cust.set(key(k), c.id);
  let hold: Awaited<ReturnType<typeof holder>> | null = null;
  const getHold = async () => (hold ??= await holder(sid));

  // รวมแถวตามเลขออเดอร์ (ไม่มีเลข = แถวละออเดอร์)
  const groups = new Map<string, number[]>();
  rows.forEach((r, i) => { const c = (r.code ?? '').trim(); const g = c ? `c:${c.toUpperCase()}` : `r:${i}`; groups.set(g, [...(groups.get(g) ?? []), i]); });
  const codes = [...groups.keys()].filter((g) => g.startsWith('c:')).map((g) => g.slice(2).replace(/[^A-Z0-9_-]/g, '').slice(0, 30)).filter(Boolean);
  const { data: ex } = codes.length ? await d.from('shop_orders').select('code').eq('shop_id', sid).in('code', codes) : { data: [] };
  const have = new Set((ex ?? []).map((o) => o.code as string));
  let unknownCust = 0, unknownProd = 0;

  for (const [g, idx] of groups) {
    const r0 = rows[idx[0]];
    const code = g.startsWith('c:') ? g.slice(2).replace(/[^A-Z0-9_-]/g, '').slice(0, 30) : '';
    if (code && have.has(code)) { res.skipped += idx.length; continue; }
    const at = parseDate(r0.date || r0.date2 || '');
    if (!at) { idx.forEach((i) => err(i, `วันที่อ่านไม่ออก (${r0.date || 'ว่าง'}) — ตรวจว่าช่อง "วันที่สั่ง" เลือกคอลัมน์ที่เป็นวันที่`)); continue; }
    const items: { product_id: string; option_id: string; name: string; qty: number; unit_price: number; total: number; fulfillment: string; customer_info: string | null; delivered: string | null; unit_cost: number | null }[] = [];
    let bad = false;
    for (const i of idx) {
      const r = rows[i];
      const pname = (r.product ?? '').trim();
      if (!pname) { err(i, 'ไม่มีชื่อสินค้า'); bad = true; break; }
      const total = num(r.total);
      if (!(total >= 0) || total > 10_000_000) { err(i, `ยอดเงินไม่ถูกต้อง (${r.total || 'ว่าง'})`); bad = true; break; }
      const qty = Math.min(20, Math.max(1, Math.round(num(r.qty)) || 1));
      const oname = (r.option ?? '').trim();
      const o = find(pname, oname) ?? (oname ? find(pname) : null);
      if (!o) unknownProd++;
      const h = o ? null : await getHold();
      items.push({
        product_id: o ? o.shop_products.id : h!.product, option_id: o ? o.id : h!.option,
        name: (oname ? `${pname} · ${oname}` : pname).slice(0, 200), qty, unit_price: Math.round((total / qty) * 100) / 100, total,
        fulfillment: o ? o.shop_products.fulfillment : 'manual', customer_info: (r.info ?? '').trim().slice(0, 300) || null,
        delivered: (r.delivered ?? '').trim().slice(0, 3000) || null, unit_cost: o?.cost != null ? Number(o.cost) : null,
      });
    }
    if (bad) continue;
    const st = STATUS.find(([re]) => re.test(r0.status ?? ''))?.[1] ?? 'completed';
    const pb = (r0.paid_by ?? '').trim();
    const paidBy = /พร้อมเพย์|promptpay|qr|โอน|bank|สลิป|slip/i.test(pb) ? 'promptpay' : /กระเป๋า|wallet|เครดิต|credit|ยอดเงิน|point/i.test(pb) ? 'wallet' : null;
    const who = (r0.customer ?? '').trim();
    let cid = who ? cust.get(key(who)) ?? cust.get(oldIdUser(who)) : undefined;
    if (!cid) { if (who) unknownCust++; cid = (await getHold()).customer; }
    const iso = at.toISOString();
    const row: Record<string, unknown> = {
      shop_id: sid, customer_id: cid, status: st, total: items.reduce((s, x) => s + x.total, 0), paid_by: st === 'cancelled' ? null : paidBy,
      created_at: iso, paid_at: st === 'cancelled' ? null : iso, expires_at: iso,
    };
    if (code) row.code = code;
    const { data: o, error } = await d.from('shop_orders').insert(row).select('id').single();
    if (error) { idx.forEach((i) => err(i, error.code === '23505' ? 'เลขออเดอร์ซ้ำ' : 'เพิ่มออเดอร์ไม่สำเร็จ')); if (error.code !== '23505') console.error('[import] order', error.message); continue; }
    const itemStatus = st === 'completed' ? 'delivered' : st === 'refunded' ? 'refunded' : 'pending';
    const { error: e2 } = await d.from('shop_order_items').insert(items.map((x) => ({ ...x, order_id: o.id, status: itemStatus, updated_at: iso })));
    if (e2) { await d.from('shop_orders').delete().eq('id', o.id); idx.forEach((i) => err(i, 'เพิ่มรายการในออเดอร์ไม่สำเร็จ')); console.error('[import] items', e2.message); continue; }
    if (code) have.add(code);
    res.added++;
  }
  if (unknownCust) res.notes.push(`${unknownCust} ออเดอร์หาลูกค้าในร้านไม่เจอ — เก็บไว้ใต้ชื่อ @oldweb_import (นำเข้าลูกค้าก่อนแล้วค่อยนำเข้าออเดอร์ จะผูกกับลูกค้าให้)`);
  if (unknownProd) res.notes.push(`${unknownProd} รายการหาสินค้าในร้านไม่เจอ — เก็บไว้ใต้ "สินค้าจากเว็บเดิม" (ซ่อนจากหน้าร้าน) ชื่อสินค้าเดิมยังอยู่ในออเดอร์`);
}

export const POST = audited('ย้ายข้อมูลเดิม', handlePOST);
