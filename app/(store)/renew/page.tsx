import { redirect } from 'next/navigation';
import { loginUrl } from '@/lib/routes';
import { getShop, baht } from '@/lib/shop';
import { getCustomer } from '@/lib/auth';
import { myRenewals } from '@/lib/renewal-web';
import { RenewClient } from './RenewClient';

export const dynamic = 'force-dynamic';

/** ต่อเมล (ลูกค้า): ผูกรายการด้วยรหัสจากร้าน → เห็นวันหมด → ต่อด้วยกระเป๋าเงิน */
export default async function Renew() {
  const me = await getCustomer();
  if (!me) redirect(loginUrl('/renew'));
  const shop = (await getShop())!;
  const list = await myRenewals(shop.id, me.id);
  return (
    <div className="rw">
      <div className="sec-head"><h1 style={{ fontSize: 26 }}>ต่อเมล</h1><span className="muted" style={{ fontSize: 14 }}>กระเป๋าเงิน {baht(me.balance)}</span></div>
      {list === null
        ? <div className="card card-pad"><p className="muted" style={{ margin: 0 }}>ร้านยังไม่เปิดต่อเมลในเว็บ · ต่อผ่านแชท LINE ของร้านได้ตามเดิม</p></div>
        : <RenewClient list={list} balance={me.balance} />}
    </div>
  );
}
