import { loginUrl } from '@/lib/routes';
import { to } from '@/lib/routes';
import { notFound, redirect } from 'next/navigation';
import { getShop, baht } from '@/lib/shop';
import { getCustomer } from '@/lib/auth';
import { db } from '@/lib/db';
import { isBankTarget } from '@/lib/thaiqr';
import { PayBox } from './PayBox';

export const dynamic = 'force-dynamic';

export default async function Checkout({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const me = await getCustomer();
  if (!me) redirect(loginUrl(`/checkout/${code}`));
  if (!/^[A-F0-9]{8}$/.test(code)) notFound();
  const shop = (await getShop())!;
  const { data: o } = await db().from('shop_orders').select('code, status, total, subtotal, discount, expires_at, shop_coupons(code), shop_order_items(id, name, qty, total, customer_info)')
    .eq('shop_id', shop.id).eq('code', code).eq('customer_id', me.id).maybeSingle();
  if (!o) notFound();
  if (o.status !== 'pending') redirect(to(`/orders/${code}`));
  const items = (o.shop_order_items ?? []) as { id: string; name: string; qty: number; total: number; customer_info: string | null }[];
  const discount = Number(o.discount ?? 0);
  const coupon = (o.shop_coupons as unknown as { code: string } | null)?.code;
  return (
    <>
      <h1 style={{ fontSize: 26, marginBottom: 16 }}>ชำระเงิน</h1>
      <div className="co co-pay">
        <div className="card co-order">
          <div className="card-head"><h3>ออเดอร์ #{o.code}</h3></div>
          {items.map((i) => <div key={i.id} className="line-item"><div className="grow"><b>{i.name}</b><small>จำนวน {i.qty}{i.customer_info ? ` · ${i.customer_info}` : ''}</small></div><b className="num">{baht(Number(i.total))}</b></div>)}
          <div className="card-pad" style={{ paddingTop: 8 }}>
            {discount > 0 && <><div className="sum-row"><span>ราคาสินค้า</span><span className="num">{baht(Number(o.subtotal))}</span></div>
              <div className="sum-row" style={{ color: 'var(--ok)' }}><span>ส่วนลด{coupon ? ` (${coupon})` : ''}</span><span className="num">−{baht(discount)}</span></div></>}
            <div className="sum-row total"><span>ยอดชำระ</span><b className="num">{baht(Number(o.total))}</b></div></div>
        </div>
        <div className="card card-pad co-box"><PayBox code={o.code} total={Number(o.total)} balance={me.balance} expiresAt={o.expires_at} bank={isBankTarget(shop.promptpay_id)} /></div>
      </div>
    </>
  );
}
