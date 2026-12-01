import { LineIcon } from '@/components/LineIcon';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { loginUrl, to } from '@/lib/routes';
import { getShop, baht } from '@/lib/shop';
import { customerEmail, getCustomer, isShopAdmin } from '@/lib/auth';
import { getAgent } from '@/lib/agents';
import { can } from '@/lib/plan';
import { db } from '@/lib/db';
import { isGuest } from '@/lib/flow';
import { shopLoyalty } from '@/lib/loyalty';
import { ProfileClient } from './ProfileClient';
import { LogoutButton } from './LogoutButton';

export const dynamic = 'force-dynamic';

/** โปรไฟล์ของฉัน: รูป · ชื่อ · ช่องทางติดต่อ · อีเมล · กระเป๋าเงิน · สรุปการซื้อ · ตั้งค่าบัญชี */
export default async function Profile() {
  const me = await getCustomer();
  if (!me) redirect(loginUrl('/my'));
  const shop = (await getShop())!;
  const d = db();
  const [email, admin, agent, av, joined, paid, loyal] = await Promise.all([
    customerEmail(me.id), isShopAdmin(), getAgent(shop, me.id),
    d.from('shop_customers').select('avatar_url').eq('id', me.id).maybeSingle(), // ยังไม่รัน 0043 = ไม่มีรูป
    d.from('shop_customers').select('created_at').eq('id', me.id).maybeSingle(),
    d.from('shop_orders').select('total').eq('customer_id', me.id).not('paid_at', 'is', null).limit(5000),
    shopLoyalty(shop.id),
  ]);
  const rewardsOn = loyal.ready && (loyal.ref.on || loyal.points.on);
  const orders = (paid.data ?? []) as { total: number }[];
  const spent = orders.reduce((s, o) => s + Number(o.total), 0);
  const since = joined.data?.created_at ? new Date(joined.data.created_at).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' }) : '';
  const guest = isGuest(me.username);
  const mailOn = can(shop.plan, 'mail');
  return (
    <div className="pf">
      <ProfileClient username={me.username} contact={me.contact} email={email} mailOn={mailOn} guest={guest} since={since}
        avatar={(av.error ? '' : av.data?.avatar_url) ?? ''} badges={[...(admin ? ['แอดมินร้าน'] : []), ...(agent ? ['ตัวแทน · ราคาส่ง'] : []), ...(guest ? ['บัญชีชั่วคราว'] : [])]} />

      <div className="pf-stats">
        <Link href={to('/wallet')} className="card pf-stat"><small>กระเป๋าเงิน</small><b className="num">{baht(me.balance)}</b><span>เติมเงิน ›</span></Link>
        <Link href={to('/orders')} className="card pf-stat"><small>ซื้อแล้ว</small><b className="num">{orders.length.toLocaleString('th-TH')}</b><span>ออเดอร์ ›</span></Link>
        <div className="card pf-stat"><small>ยอดซื้อรวม</small><b className="num">{baht(spent)}</b><span>{since ? `สมาชิกตั้งแต่ ${since}` : ''}</span></div>
      </div>

      <section className="card pf-links">
        <Link href={to('/orders')}><span aria-hidden><LineIcon icon="🧾" size={18} /></span>ประวัติการซื้อ · ดูรหัส<i>›</i></Link>
        {rewardsOn && <Link href={to('/my/rewards')}><span aria-hidden><LineIcon icon="🎁" size={18} /></span>{loyal.ref.on && loyal.points.on ? 'ชวนเพื่อน · แต้มสะสม' : loyal.ref.on ? 'ชวนเพื่อน รับเงิน' : 'แต้มสะสม'}<i>›</i></Link>}
        <Link href={to('/cart')}><span aria-hidden><LineIcon icon="🛍️" size={18} /></span>ตะกร้าสินค้า<i>›</i></Link>
        <Link href={`${to('/orders')}#app`}><span aria-hidden><LineIcon icon="📲" size={18} /></span>ดาวน์โหลดแอป · แจ้งเตือน<i>›</i></Link>
        <Link href={to('/my/password')}><span aria-hidden><LineIcon icon="🔒" size={18} /></span>{guest ? 'ตั้งบัญชีของฉัน (ชื่อ + รหัส)' : 'ตั้งรหัสผ่าน'}<i>›</i></Link>
        {admin && <a href={to('/admin')}><span aria-hidden><LineIcon icon="🛡️" size={18} /></span>หลังบ้านร้าน<i>›</i></a>}
      </section>
      <div className="pf-out"><LogoutButton /></div>
    </div>
  );
}
