'use client';
import { LineIcon } from '@/components/LineIcon';
import { useState } from 'react';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';
import { PALETTES, okHex, type Frame, type Palette } from '@/lib/palette';
import { CARD_LAYOUTS, type CardLayout } from '@/lib/themes';

export type DesignInit = { ready: boolean; palette: Palette; frame: Frame };
const FIELDS: [keyof Palette, string, string][] = [
  ['accent', 'สีหลัก', 'ปุ่ม · ราคา · ไฮไลต์'], ['accent2', 'สีคู่ไล่เฉด', 'ใช้ไล่สีกับสีหลัก'],
  ['bg', 'พื้นหลังร้าน', 'สีพื้นทั้งหน้า'], ['surface', 'สีการ์ด / กล่อง', 'พื้นของกล่องและการ์ด'], ['text', 'สีตัวอักษร', 'ข้อความทั่วไป'],
  ['head', 'สีหัวเว็บ', 'แถบด้านบน (โลโก้ · ค้นหา · เมนู) · ตัวหนังสือปรับสีให้อ่านง่ายเอง'],
];
const noHead = (x: Palette) => { const n = { ...x }; delete n.head; return n; };

/**
 * ออกแบบทั้งร้าน (แบบ Canva): โทนสีสำเร็จรูป + ปรับเองทีละสี · หัวเว็บ · ท้ายเว็บ · เมนูล่างมือถือ
 * onLive = ส่งโทนสีไปให้หน้าจำลองเปลี่ยนทันที (ยังไม่บันทึก)
 */
export function DesignPanel({ init, onLive, onClose }: { init: DesignInit; onLive: (p: Palette) => void; onClose: () => void }) {
  const [p, setP] = useState<Palette>(init.palette ?? {});
  const [f, setF] = useState<Frame>(init.frame ?? {});
  const [busy, setBusy] = useState(false);
  const setPal = (n: Palette) => { setP(n); onLive(n); };

  async function save() {
    setBusy(true);
    const r = await api('/api/admin/settings', { action: 'design', palette: p, frame: f });
    setBusy(false);
    if (!r.ok) { notify(r.error, 'error'); return; }
    notify('บันทึกการออกแบบร้านแล้ว ✓');
  }

  return (
    <div className="lb-props">
      <div className="lb-props-head"><span aria-hidden><LineIcon icon="🎨" size={16} /></span><div><b>ออกแบบทั้งร้าน</b><small>โทนสี · หัวเว็บ · ท้ายเว็บ — มีผลทุกหน้าของร้าน</small></div>
        <button type="button" className="btn ghost sm lb-close" style={{ display: 'inline-flex' }} aria-label="ปิด" onClick={onClose}>✕</button></div>
      {!init.ready && <p className="lb-warn" style={{ margin: 0 }}>ต้องรัน SQL <code>0056_shop_design.sql</code> ก่อน ถึงจะบันทึกได้</p>}

      <div className="field"><span>ชุดสีสำเร็จรูป (กดแล้วปรับต่อเองได้)</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(88px, 1fr))', gap: 8 }}>
          <button type="button" onClick={() => setPal({})} style={tile(!Object.values(p).some(okHex))}>
            <span style={{ display: 'grid', placeItems: 'center', height: 34, borderRadius: 8, border: '1px dashed var(--line)', fontSize: 11 }}>ตามธีม</span><small>ค่าเดิม</small></button>
          {PALETTES.map((x) => { const on = JSON.stringify(x.p) === JSON.stringify(noHead(p)); return (
            <button key={x.key} type="button" onClick={() => setPal({ ...x.p, ...(p.head ? { head: p.head } : {}) })} style={tile(on)} title={x.name}>
              <span style={{ display: 'flex', height: 34, borderRadius: 8, overflow: 'hidden', border: '1px solid var(--line)' }}>
                <i style={{ flex: 2, background: x.p.bg }} /><i style={{ flex: 2, background: x.p.surface }} /><i style={{ flex: 1.4, background: `linear-gradient(135deg, ${x.p.accent}, ${x.p.accent2})` }} /><i style={{ flex: 1, background: x.p.text }} /></span>
              <small>{x.name}</small></button>); })}
        </div></div>

      <div className="field"><span>ปรับสีเอง</span>
        <div style={{ display: 'grid', gap: 6 }}>{FIELDS.map(([k, l, d]) => (
          <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 8px', borderRadius: 10, border: '1px solid var(--line)', cursor: 'pointer' }}>
            <input type="color" value={okHex(p[k]) ? p[k] : '#ffffff'} onChange={(e) => setPal({ ...p, [k]: e.target.value.toLowerCase() })} style={{ width: 34, height: 30, border: 0, padding: 0, background: 'none', cursor: 'pointer' }} />
            <span style={{ flex: 1, display: 'grid' }}><b style={{ fontSize: 13 }}>{l}</b><small className="muted" style={{ fontSize: 11.5 }}>{okHex(p[k]) ? p[k] : k === 'head' && okHex(p.bg) ? 'ตามสีพื้นหลัง' : 'ตามธีม'} · {d}</small></span>
            {okHex(p[k]) && <button type="button" className="btn ghost sm" onClick={(e) => { e.preventDefault(); const n = { ...p }; delete n[k]; setPal(n); }}>ตามธีม</button>}
          </label>))}</div>
        <small className="faint">ถ้าร้านตั้ง &quot;พื้นหลัง&quot; เป็นรูป / ฉากเทศกาลไว้ จะเห็นรูปนั้นแทนสีพื้น</small></div>

      <div className="field"><span>หัวเว็บ</span>
        <div className="lb-seg">{([['left', 'โลโก้ชิดซ้าย'], ['center', 'โลโก้ตรงกลาง']] as const).map(([k, l]) => <button key={k} type="button" className={(f.logo ?? 'left') === k ? 'on' : ''} onClick={() => setF({ ...f, logo: k })}>{l}</button>)}</div>
        <div style={{ display: 'grid', gap: 6, margin: '4px 0' }}>
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>ขนาดโลโก้ <small className="faint">({f.logoH ?? 56}px{f.logoH ? '' : ' · ปกติ'})</small></span>
          <div className="lb-seg">{([[44, 'เล็ก'], [56, 'ปกติ'], [80, 'ใหญ่'], [110, 'ใหญ่มาก']] as const).map(([v, l]) => <button key={v} type="button" className={(f.logoH ?? 56) === v ? 'on' : ''} onClick={() => setF({ ...f, logoH: v === 56 ? undefined : v })}>{l}</button>)}</div>
          <input type="range" min={32} max={160} step={2} value={f.logoH ?? 56} aria-label="ขนาดโลโก้" onChange={(e) => setF({ ...f, logoH: Number(e.target.value) })} style={{ width: '100%', accentColor: 'var(--accent)' }} />
          <small className="faint" style={{ fontSize: 11.5 }}>ใช้กับโลโก้ที่อัปไว้ (แท็บข้อมูลร้าน) · มือถือย่อลงให้พอดีจออัตโนมัติ · โลโก้แนวยาวควรใช้รูปพื้นใส</small>
        </div>
        <label className="lb-check" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={f.search !== false} onChange={(e) => setF({ ...f, search: e.target.checked })} />โชว์ช่องค้นหาที่หัวเว็บ</label>
        <label className="lb-check" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={!!f.catnav} onChange={(e) => setF({ ...f, catnav: e.target.checked })} />เมนูหมวดสินค้าใต้หัวเว็บ (ทุกหน้า)</label>
        <label className="lb-check" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={!!f.modeToggle} onChange={(e) => setF({ ...f, modeToggle: e.target.checked })} />ปุ่มให้ลูกค้าสลับโหมดมืด / สว่าง 🌙</label></div>
      <div className="field"><span>รูปแบบการ์ดสินค้า</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 8 }}>
          <button type="button" onClick={() => setF({ ...f, card: undefined })} style={tile(!f.card)}>
            <span style={{ display: 'grid', placeItems: 'center', height: 46, borderRadius: 8, border: '1px dashed var(--line)', fontSize: 11 }}>ตามธีม</span><small>แต่ละธีมไม่เหมือนกัน</small></button>
          {CARD_LAYOUTS.map((c) => (
            <button key={c.key} type="button" onClick={() => setF({ ...f, card: c.key })} style={tile(f.card === c.key)} title={c.desc}>
              <CardSketch k={c.key} /><small><b>{c.name}</b></small></button>))}
        </div>
        <span style={{ fontSize: 13.5, fontWeight: 600, marginTop: 6 }}>ป้ายบนรูปสินค้า <small className="faint">(พรีออเดอร์ · ป้ายที่ร้านตั้ง)</small></span>
        <div className="lb-seg">{([['box', '▭ สี่เหลี่ยม'], ['ribbon', '▬ แถบล่างรูป'], ['pill', '⬭ แคปซูล'], ['none', 'ไม่แสดง']] as const).map(([k, l]) => <button key={k} type="button" className={(f.tag ?? 'box') === k ? 'on' : ''} onClick={() => setF({ ...f, tag: k === 'box' ? undefined : k })}>{l}</button>)}</div>
        <small className="faint" style={{ fontSize: 11.5 }}>{f.card ? CARD_LAYOUTS.find((c) => c.key === f.card)?.desc : 'ใช้แบบที่ธีมตั้งไว้ เปลี่ยนธีมแล้วการ์ดเปลี่ยนตาม'}</small></div>

      <p className="muted" style={{ margin: 0, fontSize: 12.5, lineHeight: 1.6 }}>อยากให้กล่องไหนขึ้น<b>ทุกหน้า</b> (เช่น แถบโปรโมชั่น · แถบความมั่นใจ) แตะกล่องนั้น แล้วเลือก &quot;แสดงที่หน้า: ทุกหน้า&quot;</p>

      <div className="field"><span>ท้ายเว็บ</span>
        <textarea className="input" rows={3} maxLength={300} value={f.footer ?? ''} placeholder={'ข้อความท้ายเว็บ (ไม่บังคับ) เช่น\nเปิดทุกวัน 09:00–24:00 · ตอบแชทไวใน 5 นาที'} onChange={(e) => setF({ ...f, footer: e.target.value })} />
        <label className="lb-check" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={f.footerLinks !== false} onChange={(e) => setF({ ...f, footerLinks: e.target.checked })} />โชว์ลิงก์ท้ายเว็บ (หน้าแรก · ออเดอร์ · เงื่อนไข · ช่องทางติดต่อ)</label></div>

      <div className="field"><span>มือถือ</span>
        <label className="lb-check" style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }}><input type="checkbox" checked={f.tabbar !== false} onChange={(e) => setF({ ...f, tabbar: e.target.checked })} />โชว์เมนูล่าง (หน้าแรก · ตะกร้า · ประวัติ · บัญชี)</label></div>

      <div className="lb-props-foot"><button type="button" className="btn primary" style={{ width: '100%' }} disabled={busy || !init.ready} onClick={save}>{busy ? 'กำลังบันทึก…' : 'บันทึกการออกแบบร้าน'}</button></div>
    </div>
  );
}

/** ภาพร่างเล็กของการ์ดแต่ละแบบ */
function CardSketch({ k }: { k: CardLayout }) {
  const a = 'var(--accent)', s = 'color-mix(in srgb, var(--accent) 25%, var(--surface))', l = 'var(--line)';
  const box: React.CSSProperties = { height: 46, borderRadius: 8, border: `1px solid ${l}`, padding: 4, display: 'flex', gap: 3, background: 'var(--surface)' };
  const bar = (w: string, c = l, h = 4) => <i style={{ display: 'block', width: w, height: h, borderRadius: 2, background: c }} />;
  if (k === 'row') return <span style={{ ...box, flexDirection: 'column', justifyContent: 'center' }}>{[0, 1].map((i) => <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 3 }}><i style={{ width: 13, height: 13, borderRadius: 3, background: s }} /><span style={{ flex: 1, display: 'grid', gap: 2 }}>{bar('80%')}{bar('45%', a)}</span><i style={{ width: 7, height: 7, borderRadius: '50%', background: a }} /></span>)}</span>;
  if (k === 'poster') return <span style={{ ...box, padding: 0, overflow: 'hidden', background: `linear-gradient(180deg, ${s} 40%, #222)`, flexDirection: 'column', justifyContent: 'flex-end', gap: 2 }}><span style={{ padding: '0 5px 5px', display: 'grid', gap: 2 }}>{bar('70%', '#fff')}{bar('40%', '#fff')}</span></span>;
  if (k === 'big') return <span style={{ ...box, height: 58, flexDirection: 'column' }}><i style={{ flex: 1, borderRadius: 4, background: s }} />{bar('70%')}<span style={{ display: 'flex', gap: 3 }}><i style={{ flex: 1, height: 7, borderRadius: 3, background: a }} /><i style={{ flex: 1, height: 7, borderRadius: 3, background: a }} /></span></span>;
  if (k === 'tile') return <span style={{ ...box, flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}><i style={{ width: 16, height: 16, borderRadius: '50%', background: s }} />{bar('55%')}<i style={{ width: '45%', height: 7, borderRadius: 9, background: a }} /></span>;
  return <span style={{ ...box, flexDirection: 'column' }}><i style={{ flex: 1, borderRadius: 4, background: s }} />{bar('70%')}{k === 'shop' ? <i style={{ height: 7, borderRadius: 3, background: a }} /> : bar('40%', a)}</span>;
}

const tile = (on: boolean): React.CSSProperties => ({ display: 'grid', gap: 4, padding: 6, borderRadius: 12, border: `1.5px solid ${on ? 'var(--accent)' : 'var(--line)'}`, background: on ? 'var(--accent-soft)' : 'var(--surface)', cursor: 'pointer', font: 'inherit', color: 'inherit', textAlign: 'center', fontSize: 11.5 });
