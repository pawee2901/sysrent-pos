'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';
import { AppLogo } from '@/components/AppLogo';
import { OPTIONS_MAX, parsePriceList } from '@/lib/price-list';
import { FULFILL_LABEL } from '@/lib/templates';

type Opt = { name: string; price: string; days: string };
type Item = { on: boolean; name: string; category: string; description: string; template: string; options: Opt[]; status?: 'ok' | 'err'; error?: string; open?: boolean };

const EXAMPLE = `✿ Netflix 4K ꒰ แอคไทย ꒱
🎀 ไม่รับเคลมกรณีโดนปิด
— ❨ มือถือ ไอแพด คอม ❩
୨୧ 1 days 7฿
୨୧ 30 days 88฿
— ❨ TV 1 อุปกรณ์ ❩
୨୧ 30 days 93฿

✿ Viu VIP
❨ ดูพร้อมกันได้ 2 อุปกรณ์ ❩
୨୧ 30 days 9฿ ꒰ หาร4 ꒱`;

/**
 * เพิ่มสินค้าจากข้อความรายการราคา: วางข้อความ → ระบบแยกสินค้า / หมวด / แพ็กเกจ / ราคา / อายุ
 * → แอดมินตรวจและแก้ได้ทุกช่อง → กดสร้าง (สร้างทีละชิ้นผ่านระบบสินค้าเดิม · ชิ้นที่ไม่ผ่านบอกเหตุผล แก้แล้วกดใหม่ได้)
 */
export function ImportText({ categories, onClose }: { categories: string[]; onClose: () => void }) {
  const router = useRouter();
  const [text, setText] = useState('');
  const [items, setItems] = useState<Item[] | null>(null);
  const [fulfillment, setFulfillment] = useState<'manual' | 'stock'>('manual');
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  const cats = [...new Set([...categories, ...(items ?? []).map((x) => x.category).filter(Boolean)])];
  const setItem = (i: number, p: Partial<Item>) => setItems((xs) => xs!.map((x, k) => (k === i ? { ...x, ...p, status: p.status ?? (x.status === 'ok' ? 'ok' : undefined) } : x)));
  const setOpt = (i: number, j: number, p: Partial<Opt>) => setItem(i, { options: items![i].options.map((o, k) => (k === j ? { ...o, ...p } : o)) });

  function parse() {
    const r = parsePriceList(text, categories);
    if (!r.length) { notify('ไม่เจอรายการราคาในข้อความ · แต่ละราคาต้องมีจำนวนวันกับราคา เช่น "30 days 88฿"', 'error'); return; }
    setItems(r.map((p) => ({ on: true, name: p.name, category: p.category, description: p.description, template: p.template, options: p.options.map((o) => ({ name: o.name, price: String(o.price), days: o.days ? String(o.days) : '' })) })));
  }

  const problem = (x: Item) => !x.name.trim() ? 'ใส่ชื่อสินค้า' : !x.options.length ? 'ต้องมีอย่างน้อย 1 แพ็กเกจ' : x.options.length > OPTIONS_MAX ? `แพ็กเกจได้สูงสุด ${OPTIONS_MAX} แบบต่อสินค้า` : x.options.some((o) => !o.name.trim()) ? 'มีแพ็กเกจที่ไม่มีชื่อ' : x.options.some((o) => !(Number(o.price) > 0)) ? 'มีแพ็กเกจที่ราคาไม่ถูกต้อง' : '';
  const todo = (items ?? []).filter((x) => x.on && x.status !== 'ok');

  async function create() {
    if (!items) return;
    const bad = todo.find(problem);
    if (bad) { notify(`${bad.name || 'สินค้า'}: ${problem(bad)}`, 'error'); return; }
    setBusy(true);
    let ok = 0, fail = 0;
    const next = [...items];
    for (let i = 0; i < next.length; i++) {
      const x = next[i];
      if (!x.on || x.status === 'ok') continue;
      setProgress(`กำลังสร้าง ${ok + fail + 1} / ${todo.length} · ${x.name}`);
      const r = await api('/api/admin/products', { action: 'save', data: {
        name: x.name.trim().slice(0, 80), category: x.category.trim().slice(0, 30), description: x.description.slice(0, 3000), template: x.template, fulfillment, active,
        options: x.options.map((o) => ({ name: o.name.trim().slice(0, 60), price: Number(o.price), duration_days: o.days ? Math.max(1, Math.round(Number(o.days))) : null })),
      } });
      next[i] = r.ok ? { ...x, status: 'ok', error: undefined } : { ...x, status: 'err', error: r.error };
      if (r.ok) ok++; else fail++;
      setItems([...next]);
    }
    setBusy(false); setProgress('');
    router.refresh();
    if (!fail) { notify(`สร้างสินค้าแล้ว ${ok} รายการ ✓`); onClose(); }
    else notify(`สร้างแล้ว ${ok} · ไม่สำเร็จ ${fail} รายการ (ดูเหตุผลที่การ์ดสีแดง แก้แล้วกดสร้างอีกครั้ง)`, 'error');
  }

  return (
    <>
      <div className="drawer-bg open" onClick={() => !busy && onClose()} />
      <aside className="drawer open" style={{ width: 'min(760px, 100vw)' }} aria-label="เพิ่มสินค้าจากข้อความ">
        <div className="drawer-head"><b style={{ flex: 1, fontSize: 17 }}>📋 เพิ่มสินค้าจากข้อความ</b><button type="button" className="icon-btn" disabled={busy} onClick={onClose} aria-label="ปิด">✕</button></div>
        <div className="drawer-body" style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          {!items ? <>
            <p className="muted" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.7 }}>วางรายการราคาที่โพสต์ใน LINE / Facebook ได้เลย ระบบแยกให้เป็น <b>สินค้า · หมวด · แพ็กเกจ · ราคา · อายุ(วัน)</b> แล้วให้ตรวจ/แก้ก่อนสร้าง<br />
              บรรทัดหัวสินค้าขึ้นต้นด้วย ✿ · กลุ่มแพ็กเกจขึ้นต้นด้วย — · ราคาเช่น <code>୨୧ 30 days 88฿ ꒰ หาร4 ꒱</code> · หมายเหตุ 🎀 / ❨ ❩ ลงคำอธิบายสินค้า</p>
            <textarea className="input" rows={16} value={text} placeholder={EXAMPLE} onChange={(e) => setText(e.target.value)} style={{ fontFamily: 'inherit', lineHeight: 1.6 }} />
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn primary" disabled={!text.trim()} onClick={parse}>แยกสินค้า →</button>
              <button type="button" className="btn ghost" onClick={() => setText(EXAMPLE)}>ใส่ตัวอย่าง</button>
            </div>
          </> : <>
            <div className="card card-pad" style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 14 }}>พบ <b>{items.length}</b> สินค้า · <b>{items.reduce((s, x) => s + x.options.length, 0)}</b> แพ็กเกจ</span>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13.5 }}>การส่งของ
                <select className="input" style={{ width: 'auto', height: 34 }} value={fulfillment} onChange={(e) => setFulfillment(e.target.value as 'manual' | 'stock')}>
                  <option value="manual">{FULFILL_LABEL.manual}</option><option value="stock">{FULFILL_LABEL.stock} (ต้องเติมสต็อก)</option></select></label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />เปิดขายทันที</label>
              <button type="button" className="btn ghost sm" style={{ marginLeft: 'auto' }} disabled={busy} onClick={() => setItems(null)}>← แก้ข้อความ</button>
            </div>
            <datalist id="imp-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
            {items.map((x, i) => {
              const err = x.on && x.status !== 'ok' ? problem(x) : '';
              return (
                <section key={i} className="card card-pad" style={{ display: 'grid', gap: 10, opacity: x.on ? 1 : .5, borderColor: x.status === 'ok' ? 'var(--ok)' : x.status === 'err' || err ? 'var(--bad)' : undefined }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <input type="checkbox" checked={x.on} disabled={x.status === 'ok'} aria-label="สร้างสินค้านี้" onChange={(e) => setItem(i, { on: e.target.checked })} />
                    <AppLogo template={x.template} name={x.name || '?'} />
                    <input className="input" style={{ flex: 1, fontWeight: 700 }} value={x.name} maxLength={80} aria-label="ชื่อสินค้า" onChange={(e) => setItem(i, { name: e.target.value })} />
                    <input className="input" style={{ width: 130 }} list="imp-cats" value={x.category} maxLength={30} placeholder="หมวด" aria-label="หมวด" onChange={(e) => setItem(i, { category: e.target.value })} />
                  </div>
                  {x.status === 'ok' && <small style={{ color: 'var(--ok)', fontWeight: 600 }}>✓ สร้างแล้ว</small>}
                  {x.status === 'err' && <small style={{ color: 'var(--bad)' }}>✕ {x.error}</small>}
                  {err && <small style={{ color: 'var(--bad)' }}>{err}</small>}
                  <div style={{ display: 'grid', gap: 6 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 76px 30px', gap: 6, fontSize: 12, color: 'var(--muted)' }}><span>แพ็กเกจ</span><span>ราคา ฿</span><span>อายุ (วัน)</span><span /></div>
                    {x.options.map((o, j) => (
                      <div key={j} style={{ display: 'grid', gridTemplateColumns: '1fr 90px 76px 30px', gap: 6 }}>
                        <input className="input" value={o.name} maxLength={60} aria-label="ชื่อแพ็กเกจ" onChange={(e) => setOpt(i, j, { name: e.target.value })} />
                        <input className="input" inputMode="decimal" value={o.price} aria-label="ราคา" onChange={(e) => setOpt(i, j, { price: e.target.value.replace(/[^\d.]/g, '') })} />
                        <input className="input" inputMode="numeric" value={o.days} aria-label="อายุ (วัน)" onChange={(e) => setOpt(i, j, { days: e.target.value.replace(/\D/g, '') })} />
                        <button type="button" className="btn ghost sm" aria-label="ลบแพ็กเกจ" onClick={() => setItem(i, { options: x.options.filter((_, k) => k !== j) })}>✕</button>
                      </div>))}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {x.options.length < OPTIONS_MAX && <button type="button" className="btn ghost sm" onClick={() => setItem(i, { options: [...x.options, { name: '30 วัน', price: '', days: '30' }] })}>＋ เพิ่มแพ็กเกจ</button>}
                      <button type="button" className="btn ghost sm" onClick={() => setItem(i, { open: !x.open })}>{x.open ? 'ซ่อนคำอธิบาย' : `คำอธิบาย${x.description ? ' ✎' : ''}`}</button>
                    </div>
                    {x.open && <textarea className="input" rows={3} maxLength={3000} value={x.description} placeholder="คำอธิบายสินค้า (ไม่บังคับ)" onChange={(e) => setItem(i, { description: e.target.value })} />}
                  </div>
                </section>
              );
            })}
          </>}
        </div>
        {items && (
          <div className="drawer-foot" style={{ display: 'grid', gap: 6 }}>
            {progress && <small className="muted">{progress}</small>}
            <button type="button" className="btn primary" disabled={busy || !todo.length} onClick={create}>{busy ? 'กำลังสร้าง…' : todo.length ? `สร้างสินค้า ${todo.length} รายการ` : 'สร้างครบแล้ว'}</button>
            <small className="faint" style={{ fontSize: 12 }}>สร้างแล้วแก้ต่อได้ทุกอย่างในหน้าสินค้า (รูป · คำอธิบาย · ราคาตัวแทน · สต็อก ฯลฯ)</small>
          </div>
        )}
      </aside>
    </>
  );
}
