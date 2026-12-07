import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { REF_COOKIE, referrerId } from '@/lib/loyalty';
import { z } from 'zod';
import { db } from '@/lib/db';
import { notifySignup } from '@/lib/notify';
import { body, fail, requireShop } from '@/lib/api';
import { isHuman } from '@/lib/turnstile';
import { shopFlow } from '@/lib/flow-server';
import { GUEST_PREFIX, isGuest } from '@/lib/flow';
import { clientIp, endSession, getCustomer, hashPassword, loginFailed, loginLocked, loginOk, startSession, verifyPassword } from '@/lib/auth';

const schema = z.object({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_]{3,20}$/, 'ชื่อผู้ใช้ใช้ได้แค่ a-z, 0-9, _ ยาว 3–20 ตัว'),
  password: z.string().min(6, 'รหัสผ่านอย่างน้อย 6 ตัว').max(72),
  contact: z.string().trim().max(60).optional().default(''),
  email: z.union([z.literal(''), z.string().trim().toLowerCase().email('อีเมลไม่ถูกต้อง').max(120)]).optional().default(''),
  turnstile: z.string().max(2048).optional(),
});
// เข้าสู่ระบบ: ชื่อผู้ใช้หลวม ๆ (ชื่อบัญชีหลังบ้านของร้านอาจมีตัวอักษรนอก a-z0-9_)
const loginSchema = z.object({
  username: z.string().trim().toLowerCase().min(1, 'กรอกชื่อผู้ใช้หรืออีเมล').max(120),
  password: z.string().min(1, 'กรอกรหัสผ่าน').max(72),
  turnstile: z.string().max(2048).optional(),
});
/** อีเมลนี้มีลูกค้าคนอื่นในร้านใช้อยู่แล้วไหม (ใช้อีเมลล็อกอินได้ จึงห้ามซ้ำ) */
async function emailTaken(shopId: string, email: string, exceptId?: string) {
  let q = db().from('shop_customers').select('id').eq('shop_id', shopId).eq('email', email).limit(1);
  if (exceptId) q = q.neq('id', exceptId);
  const { data, error } = await q;
  return !error && (data?.length ?? 0) > 0;
}
const emailSchema = z.object({ email: z.string().trim().toLowerCase().email('อีเมลไม่ถูกต้อง').max(120) });

const pwSchema = z.object({
  current: z.string().min(1, 'กรอกรหัสผ่านเดิม').max(72),
  password: z.string().min(6, 'รหัสผ่านใหม่อย่างน้อย 6 ตัว').max(72),
});

type Ctx ={ params: Promise<{ action: string }> };

/** POST /api/auth/register · /login · /logout · /password (ลูกค้าของร้าน) */
export async function POST(req: Request, { params }: Ctx) {
  const { action } = await params;
  const s = await requireShop();
  if ('res' in s) return s.res;
  const shop = s.shop;

  if (action === 'logout') { await endSession('customer'); return NextResponse.json({ ok: true }); }
  if (action === 'email') {
    const me = await getCustomer();
    if (!me) return fail('กรุณาเข้าสู่ระบบ', 401);
    const p = await body(req, emailSchema);
    if ('res' in p) return p.res;
    if (await emailTaken(shop.id, p.data.email, me.id)) return fail('อีเมลนี้มีบัญชีอื่นใช้แล้ว', 409);
    const { error } = await db().from('shop_customers').update({ email: p.data.email }).eq('id', me.id).eq('shop_id', shop.id);
    return error ? fail(/email/.test(error.message) ? 'ร้านยังไม่เปิดระบบอีเมล (ยังไม่ได้รัน SQL 0020)' : 'บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  // โปรไฟล์: แก้ช่องทางติดต่อ (อีเมลใช้ action email · รูปใช้ /api/auth/avatar)
  if (action === 'profile') {
    const me = await getCustomer();
    if (!me) return fail('กรุณาเข้าสู่ระบบ', 401);
    const p = await body(req, z.object({ contact: z.string().trim().max(60) }));
    if ('res' in p) return p.res;
    const { error } = await db().from('shop_customers').update({ contact: p.data.contact }).eq('id', me.id).eq('shop_id', shop.id);
    return error ? fail('บันทึกไม่สำเร็จ', 500) : NextResponse.json({ ok: true });
  }
  // บัญชีชั่วคราว (ซื้อแบบไม่สมัคร) → ตั้งชื่อผู้ใช้ + รหัสผ่านของตัวเอง ไม่ต้องใส่รหัสเดิม
  if (action === 'claim') {
    const me = await getCustomer();
    if (!me) return fail('กรุณาเข้าสู่ระบบ', 401);
    if (!isGuest(me.username)) return fail('บัญชีนี้ตั้งชื่อผู้ใช้ไว้แล้ว', 400);
    const p = await body(req, z.object({ username: schema.shape.username, password: schema.shape.password, contact: z.string().trim().max(60).default('') }));
    if ('res' in p) return p.res;
    if (p.data.username.startsWith(GUEST_PREFIX)) return fail('ชื่อผู้ใช้ห้ามขึ้นต้นด้วย guest_', 400);
    const upd: Record<string, string> = { username: p.data.username, pass_hash: await hashPassword(p.data.password) };
    if (p.data.contact) upd.contact = p.data.contact;
    const { error } = await db().from('shop_customers').update(upd).eq('id', me.id).eq('shop_id', shop.id);
    return error ? (error.code === '23505' ? fail('ชื่อผู้ใช้นี้มีคนใช้แล้ว', 409) : fail('บันทึกไม่สำเร็จ', 500)) : NextResponse.json({ ok: true });
  }
  if (action === 'password') {
    const me = await getCustomer();
    if (!me) return fail('กรุณาเข้าสู่ระบบ', 401);
    const p = await body(req, pwSchema);
    if ('res' in p) return p.res;
    const keys = [`${shop.id}:pw:${me.id}`];
    if (await loginLocked(keys)) return fail('ลองผิดหลายครั้งเกินไป กรุณารอ 15 นาที', 429);
    const d = db();
    const { data: c } = await d.from('shop_customers').select('pass_hash').eq('id', me.id).eq('shop_id', shop.id).maybeSingle();
    if (!c || !(await verifyPassword(p.data.current, c.pass_hash))) { await loginFailed(keys); return fail('รหัสผ่านเดิมไม่ถูกต้อง', 400); }
    await loginOk(keys);
    const { error } = await d.from('shop_customers').update({ pass_hash: await hashPassword(p.data.password) }).eq('id', me.id).eq('shop_id', shop.id);
    return error ? fail('บันทึกไม่สำเร็จ กรุณาลองใหม่', 500) : NextResponse.json({ ok: true });
  }
  if (action !== 'login' && action !== 'register') return fail('ไม่พบ', 404);

  const b = action === 'register' ? await body(req, schema) : await body(req, loginSchema);
  if ('res' in b) return b.res;
  const { username, password } = b.data;
  const reg = action === 'register' ? (b.data as z.infer<typeof schema>) : null;
  const contact = reg?.contact ?? '', email = reg?.email ?? '';
  const d = db();
  const ip = await clientIp();
  const keys = [`${shop.id}:ip:${ip}`, `${shop.id}:u:${username}`];
  if (await loginLocked(keys)) return fail('ลองผิดหลายครั้งเกินไป กรุณารอ 15 นาที', 429);
  if (!(await isHuman(b.data.turnstile, ip))) return fail('กรุณายืนยันว่าคุณเป็นมนุษย์ แล้วลองอีกครั้ง', 403);

  if (action === 'register') {
    if (username.startsWith(GUEST_PREFIX)) return fail('ชื่อผู้ใช้ห้ามขึ้นต้นด้วย guest_', 400);
    // ช่องที่ร้านตั้งเป็น "บังคับ" (ตั้งค่าร้าน → ขั้นตอนสมัคร · สั่งซื้อ)
    const fl = await shopFlow(shop.id);
    if (fl.contact === 'required' && !contact.trim()) return fail('กรุณากรอก LINE ID หรือเบอร์โทร', 400);
    if (fl.email === 'required' && !email) return fail('กรุณากรอกอีเมล', 400);
    if (email && await emailTaken(shop.id, email)) return fail('อีเมลนี้มีบัญชีอื่นใช้แล้ว ลองเข้าสู่ระบบด้วยอีเมลนี้', 409);
    const { count } = await d.from('shop_customers').select('id', { count: 'exact', head: true }).eq('shop_id', shop.id).gte('created_at', new Date(Date.now() - 3_600_000).toISOString());
    if ((count ?? 0) > 200) return fail('มีการสมัครจำนวนมาก กรุณาลองใหม่ภายหลัง', 429);
    const { data, error } = await d.from('shop_customers').insert({ shop_id: shop.id, username, pass_hash: await hashPassword(password), contact }).select('id').single();
    if (error) return error.code === '23505' ? fail('ชื่อผู้ใช้นี้มีคนใช้แล้ว', 409) : fail('สมัครไม่สำเร็จ กรุณาลองใหม่', 500);
    if (email) await d.from('shop_customers').update({ email }).eq('id', data.id); // แยกคำสั่ง: ยังไม่รัน 0020 ก็สมัครได้
    // สมัครผ่านลิงก์ชวนเพื่อน (คุกกี้ ref) → จำคนชวนไว้ ให้รางวัลเมื่อจ่ายออเดอร์แรก · ยังไม่รัน 0065 = ข้าม
    const ref = await referrerId(shop.id, (await cookies()).get(REF_COOKIE)?.value);
    if (ref && ref !== data.id) await d.from('shop_customers').update({ referred_by: ref }).eq('id', data.id);
    await startSession(shop.id, data.id, 30);
    notifySignup(shop, username, contact ?? "");
    return NextResponse.json({ ok: true });
  }

  // ล็อกอินด้วยอีเมลได้ (มี @) — บัญชีเก่าอาจใช้อีเมลซ้ำกัน: ลองทีละบัญชีจนกว่ารหัสจะตรง
  type Row = { id: string; pass_hash: string; blocked: boolean };
  let c: Row | null = null;
  if (username.includes('@')) {
    const { data: rows } = await d.from('shop_customers').select('id, pass_hash, blocked').eq('shop_id', shop.id).eq('email', username).limit(5);
    for (const r of (rows ?? []) as Row[]) if (await verifyPassword(password, r.pass_hash)) { c = r; break; }
  } else {
    const { data } = await d.from('shop_customers').select('id, pass_hash, blocked').eq('shop_id', shop.id).eq('username', username).maybeSingle();
    if (data && (await verifyPassword(password, data.pass_hash))) c = data as Row;
  }
  if (!c) {
    // ไม่ใช่ลูกค้า → ลองบัญชีหลังบ้านของร้าน (ชื่อ + รหัสเดียวกับหน้าเข้าหลังบ้าน) = เข้าหลังบ้านเลย
    const { data: s } = await d.from('shops').select('admin_username, admin_pass_hash').eq('id', shop.id).single();
    if (s?.admin_pass_hash && s.admin_username.toLowerCase() === username && await verifyPassword(password, s.admin_pass_hash)) {
      await loginOk([...keys, `${shop.id}:admin:${ip}`, `${shop.id}:admin`]);
      await startSession(shop.id, null, 7);
      return NextResponse.json({ ok: true, admin: true });
    }
    await loginFailed(keys);
    return fail('ชื่อผู้ใช้/อีเมล หรือรหัสผ่านไม่ถูกต้อง', 401);
  }
  if (c.blocked) return fail('บัญชีนี้ถูกระงับ กรุณาติดต่อร้าน', 403);
  await loginOk(keys);
  await startSession(shop.id, c.id, 30);
  return NextResponse.json({ ok: true });
}
