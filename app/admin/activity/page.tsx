import { redirect } from 'next/navigation';
import { adminShop, when } from '@/lib/admin-page';
import { adminKind } from '@/lib/auth';
import { db } from '@/lib/db';
import { to } from '@/lib/routes';
import css from '../fin.module.css';
import s from './activity.module.css';

export const dynamic = 'force-dynamic';

type Row = { id: number; actor: string; area: string; action: string; detail: string; ip: string; created_at: string };

/** หลังบ้าน → ตั้งค่า → ประวัติแอดมิน: ใครทำอะไร เมื่อไหร่ (เฉพาะเจ้าของร้าน) */
export default async function AdminActivity({ searchParams }: { searchParams: Promise<{ who?: string; area?: string; before?: string }> }) {
  const shop = await adminShop();
  if (!shop) return null;
  if ((await adminKind()) !== 'owner') redirect(to('/admin'));
  const sp = await searchParams;
  const d = db();
  let q = d.from('shop_audit').select('id, actor, area, action, detail, ip, created_at').eq('shop_id', shop.id).order('id', { ascending: false }).limit(100);
  if (sp.who) q = q.eq('actor', sp.who);
  if (sp.area) q = q.eq('area', sp.area);
  if (sp.before && /^\d+$/.test(sp.before)) q = q.lt('id', Number(sp.before));
  const [{ data, error }, facets] = await Promise.all([q, d.from('shop_audit').select('actor, area').eq('shop_id', shop.id).order('id', { ascending: false }).limit(2000)]);
  const rows = (data ?? []) as Row[];
  const actors = [...new Set((facets.data ?? []).map((f) => f.actor as string))];
  const areas = [...new Set((facets.data ?? []).map((f) => f.area as string))].sort();
  const href = (p: Record<string, string | undefined>) => {
    const u = new URLSearchParams(Object.entries({ who: sp.who, area: sp.area, ...p }).filter((e): e is [string, string] => !!e[1]));
    const qs = u.toString();
    return to('/admin/activity') + (qs ? `?${qs}` : '');
  };
  // จัดกลุ่มตามวัน
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const k = new Date(r.created_at).toLocaleDateString('th-TH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' });
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }

  return (
    <div className={css.wrap}>
      <div className="page-head"><div><h1>ประวัติแอดมิน</h1><p>ใครแก้อะไรในหลังบ้าน เมื่อไหร่ · เห็นเฉพาะเจ้าของร้าน</p></div></div>
      {error && <p className={`${css.note} ${css.warn}`}>ต้องรัน SQL <code>0065_growth.sql</code> ใน Supabase ก่อน ระบบถึงจะเริ่มจดประวัติ</p>}

      <div className={css.bar}>
        <div className={css.chips}>
          <a href={href({ who: '' })} className={!sp.who ? css.on : ''}>ทุกคน</a>
          {actors.map((a) => <a key={a} href={href({ who: a })} className={sp.who === a ? css.on : ''}>{a}</a>)}
        </div>
      </div>
      {areas.length > 1 && (
        <div className={css.chips}>
          <a href={href({ area: '' })} className={!sp.area ? css.on : ''}>ทุกเมนู</a>
          {areas.map((a) => <a key={a} href={href({ area: a })} className={sp.area === a ? css.on : ''}>{a}</a>)}
        </div>
      )}

      <section className={css.box}>
        {!rows.length ? <p className={css.empty}>{error ? 'ยังไม่เริ่มจด' : 'ยังไม่มีประวัติ — ทุกครั้งที่แอดมินบันทึก แก้ ลบ คืนเงิน หรือปรับยอดเงิน จะขึ้นที่นี่'}</p> : [...groups].map(([day, list]) => (
          <div key={day}>
            <div className={css.dateHead}><span>{day}</span><span>{list.length} รายการ</span></div>
            <div className={css.rows}>{list.map((r) => (
              <div key={r.id} className={css.row}>
                <span className={css.ic}>{r.actor === 'เจ้าของร้าน' ? 'เจ' : r.actor.replace('@', '').slice(0, 2).toUpperCase()}</span>
                <div className={css.main}>
                  <b><span className={css.tag}>{r.area}</span> {r.action}</b>
                  {r.detail && <small className={s.detail} title={r.detail}>{r.detail}</small>}
                  <small>{r.actor} · {when(r.created_at)}{r.ip ? ` · IP ${r.ip}` : ''}</small>
                </div>
              </div>))}</div>
          </div>
        ))}
      </section>
      {rows.length === 100 && <div><a className="btn soft" href={href({ before: String(rows[rows.length - 1].id) })}>ดูเก่ากว่านี้ ›</a></div>}
    </div>
  );
}
