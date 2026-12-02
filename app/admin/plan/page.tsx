import { adminShop } from '@/lib/admin-page';
import { db } from '@/lib/db';
import { shopSenders } from '@/lib/mail';
import { COMPARE, LIMIT_LABEL, PLAN_LABEL, PLAN_PRICE, POPULAR, TIERS, compareCell, isLegacy, limitOf, limitText, planOf, type Limit } from '@/lib/plan';
import css from './plan.module.css';

export const dynamic = 'force-dynamic';

/** หลังบ้าน → แพ็กเกจ: แพ็กของร้าน · ใช้ไปเท่าไร · เทียบ 5 แพ็ก (อัปเกรดที่ sysrent.shop) */
export default async function AdminPlan() {
  const shop = await adminShop();
  if (!shop) return null;
  const plan = planOf(shop.plan), d = db(), sid = shop.id;
  const n = async (q: PromiseLike<{ count: number | null; error: unknown }>) => { const r = await q; return r.error ? null : r.count ?? 0; };
  const [products, coupons, boxes, renewals, staff, senders] = await Promise.all([
    n(d.from('shop_products').select('id', { count: 'exact', head: true }).eq('shop_id', sid)),
    n(d.from('shop_coupons').select('id', { count: 'exact', head: true }).eq('shop_id', sid)),
    n(d.from('shop_otp_mailboxes').select('id', { count: 'exact', head: true }).eq('shop_id', sid)),
    n(d.from('shop_renewals').select('id', { count: 'exact', head: true }).eq('shop_id', sid).eq('status', 'active')),
    n(d.from('shop_customers').select('id', { count: 'exact', head: true }).eq('shop_id', sid).eq('role', 'admin')),
    shopSenders(sid).then((s) => s.emails.length),
  ]);
  const usage: [Limit, number | null][] = [['products', products], ['coupons', coupons], ['otp_mailboxes', boxes], ['mail_senders', senders], ['renewals', renewals], ['staff', staff]];

  return (
    <>
      <div className="page-head"><div><h1>แพ็กเกจ</h1><p>แพ็กของร้านตอนนี้ · ใช้ไปเท่าไร · เทียบทุกแพ็ก</p></div></div>

      <section className={`card ${css.now}`}>
        <div>
          <small className="muted">แพ็กของร้านตอนนี้</small>
          <h2>{PLAN_LABEL[plan]}</h2>
          {isLegacy(plan) && <p className="muted" style={{ margin: 0 }}>แพ็กเดิมของร้าน ใช้ได้ทุกฟังก์ชันเท่าแพ็ก ฿599 ในราคาเดิม</p>}
        </div>
        <a className="btn primary" href="https://sysrent.shop" target="_blank" rel="noopener noreferrer">เปลี่ยน / อัปเกรดแพ็กที่ sysrent.shop</a>
      </section>

      <section className={css.usage}>
        {usage.map(([k, used]) => {
          const lim = limitOf(plan, k), pct = lim ? Math.min(100, Math.round(((used ?? 0) / lim) * 100)) : 0;
          return (
            <div key={k} className={`card ${css.use}`}>
              <small className="muted">{LIMIT_LABEL[k]}</small>
              <b className="num">{used ?? '–'}<span className="muted"> / {limitText(lim, k)}</span></b>
              {lim !== null && lim > 0 && limitText(lim, k) !== 'ไม่จำกัด' && <div className={`meter${pct >= 80 ? ' warn' : ''}`}><i style={{ width: `${pct}%` }} /></div>}
              {lim === 0 && <small className="faint">ยังไม่มีในแพ็กนี้</small>}
            </div>
          );
        })}
      </section>

      <section className="card" style={{ overflowX: 'auto' }}>
        <table className={css.cmp}>
          <thead>
            <tr>
              <th />
              {TIERS.map((t) => (
                <th key={t} className={t === plan ? css.cur : undefined}>
                  {t === POPULAR && <span className={css.hot}>ขายดี</span>}
                  <b>฿{PLAN_PRICE[t]}</b>
                  <small>{PLAN_LABEL[t].split(' · ')[1]}</small>
                  {t === plan && <span className={css.mine}>แพ็กของร้าน</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARE.map((row) => (
              <tr key={row.label}>
                <td>{row.label}</td>
                {TIERS.map((t) => {
                  const v = compareCell(t, row);
                  return <td key={t} className={t === plan ? css.cur : undefined}>{v === true ? <span className={css.yes} aria-label="มี">✓</span> : v === false ? <span className="faint" aria-label="ไม่มี">–</span> : v}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="faint" style={{ margin: 0, padding: '12px 16px', fontSize: 13 }}>ตรวจสลิปทุกแพ็กจ่ายตามจริง ฿0.30/สลิป ตัดจากกระเป๋า SysRent</p>
      </section>
    </>
  );
}
