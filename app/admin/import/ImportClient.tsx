'use client';
import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';
import { readBook, type Sheet } from '@/lib/sheet-read';
import { FIELDS, KINDS, autoMap, bestSheet, type ImportKind } from '@/lib/import-fields';
import css from '../fin.module.css';
import s from './import.module.css';

type Result = { added: number; updated: number; skipped: number; errors: string[]; notes: string[] };
const ADDED: Record<ImportKind, string> = { products: 'สินค้าใหม่', customers: 'ลูกค้าใหม่', renewals: 'รายการต่อเมล', orders: 'ออเดอร์' };
const UPDATED: Record<ImportKind, string> = { products: 'แพ็กเกจที่เพิ่ม', customers: 'อัปเดตยอดเงิน', renewals: '', orders: '' };

/** ย้ายข้อมูลจากเว็บเดิม: เลือกประเภท → อัปไฟล์ → จับคู่คอลัมน์ → ดูตัวอย่าง → นำเข้า */
export function ImportClient({ kinds, options }: { kinds: ImportKind[]; options: { id: string; label: string }[] }) {
  const router = useRouter();
  const [kind, setKind] = useState<ImportKind>(kinds[0] ?? 'products');
  // ไฟล์เดียวใช้ได้ทุกแท็บ: ไฟล์ที่มีหลายชีต → แต่ละแท็บเลือกชีตที่ตรงกับตัวเองให้
  const [book, setBook] = useState<{ name: string; sheets: Sheet[] } | null>(null);
  const [sheet, setSheet] = useState(0);
  const [map, setMap] = useState<Record<string, number>>({});
  const [opt, setOpt] = useState({ active: false, fulfillment: 'manual' as 'manual' | 'stock', update_balance: false, option_id: '' });
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const fields = FIELDS[kind];
  const info = KINDS.find((k) => k.k === kind)!;

  const file = book ? book.sheets[sheet] ?? book.sheets[0] : null;
  const chooseSheet = (k: ImportKind, b: { sheets: Sheet[] } | null, i?: number) => {
    if (!b) { setMap({}); return; }
    const j = i ?? bestSheet(k, b.sheets);
    setSheet(j);
    setMap(autoMap(k, b.sheets[j].t.head));
  };
  const reset = (k: ImportKind) => { setKind(k); setResult(null); chooseSheet(k, book); };
  const pick = async (f: File | undefined) => {
    if (!f) return;
    setResult(null);
    try {
      const b = { name: f.name, sheets: await readBook(f) };
      setBook(b);
      chooseSheet(kind, b);
    } catch (e) { notify(e instanceof Error ? e.message : 'อ่านไฟล์ไม่ได้', 'error'); }
    if (input.current) input.current.value = '';
  };

  // แถวตัวอย่างจากไฟล์ตัวอย่าง (ลืมลบ) → ไม่นำเข้า
  const rows = useMemo(() => {
    if (!file) return [];
    const use = fields.filter((f) => (map[f.key] ?? -1) >= 0);
    return file.t.rows.map((r) => Object.fromEntries(use.map((f) => [f.key, r[map[f.key]] ?? ''])))
      .filter((r) => !use.every((f) => r[f.key] === f.eg));
  }, [file, map, fields]);
  const missing = fields.filter((f) => f.req && (map[f.key] ?? -1) < 0);
  const needOne = kind === 'customers' && !['username', 'email', 'contact', 'name', 'old_id'].some((k) => (map[k] ?? -1) >= 0);

  const run = async () => {
    if (!file || missing.length || needOne) return;
    if (!(await ask(`นำเข้า${info.l} ${rows.length.toLocaleString()} แถว`, { text: 'ข้อมูลที่มีอยู่แล้วในร้านจะไม่ถูกลบหรือเขียนทับ (ยกเว้นเลือกให้อัปเดตยอดเงิน) · นำเข้าซ้ำได้ แถวที่มีแล้วจะถูกข้าม', ok: 'เริ่มนำเข้า' }))) return;
    const size = kind === 'customers' ? 100 : 200;
    // ตัดเป็นชุด · ออเดอร์: ไม่ตัดกลางเลขออเดอร์เดียวกัน
    const chunks: { first: number; rows: typeof rows }[] = [];
    let cur: typeof rows = [], start = 0;
    rows.forEach((r, i) => {
      if (cur.length >= size && !(kind === 'orders' && r.code && r.code === rows[i - 1]?.code)) { chunks.push({ first: start + 2, rows: cur }); cur = []; start = i; }
      cur.push(r);
    });
    if (cur.length) chunks.push({ first: start + 2, rows: cur });
    const total: Result = { added: 0, updated: 0, skipped: 0, errors: [], notes: [] };
    setBusy({ done: 0, total: rows.length });
    let done = 0;
    for (const c of chunks) {
      const r = await api<{ result: Result }>('/api/admin/import', { kind, first: c.first, rows: c.rows, opts: { ...opt, option_id: opt.option_id || null } });
      const part = r.data?.result ?? null;
      if (part) {
        total.added += part.added; total.updated += part.updated; total.skipped += part.skipped;
        total.errors.push(...part.errors);
        for (const n of part.notes) if (!total.notes.includes(n)) total.notes.push(n);
      }
      if (!r.ok) { total.errors.push(`แถว ${c.first}–${c.first + c.rows.length - 1}: ${r.error}`); if (r.status === 403 || r.status === 401) break; }
      done += c.rows.length;
      setBusy({ done, total: rows.length });
    }
    setBusy(null);
    setResult(total);
    router.refresh();
  };

  if (!kinds.length) return <div className={css.wrap}><p className={css.empty}>บัญชีนี้ไม่มีสิทธิ์นำเข้าข้อมูล</p></div>;

  return (
    <div className={css.wrap}>
      <div className="page-head"><div><h1>ย้ายข้อมูลจากเว็บเดิม</h1><p>ส่งออกไฟล์ Excel / CSV จากเว็บเดิม แล้วอัปขึ้นที่นี่ ระบบจับคู่คอลัมน์ให้เอง</p></div></div>

      <div className={css.tabs} role="tablist">
        {KINDS.filter((k) => kinds.includes(k.k)).map((k) => (
          <button key={k.k} type="button" role="tab" aria-selected={kind === k.k} className={kind === k.k ? css.on : ''} onClick={() => reset(k.k)}>{k.l}</button>))}
      </div>

      <p className={css.note}>แนะนำลำดับ: <b>สินค้า → ลูกค้า → ต่อเมล → ออเดอร์</b> เพื่อให้ต่อเมลและออเดอร์ผูกกับสินค้าและลูกค้าได้ถูกคน · นำเข้าซ้ำได้ แถวที่มีในร้านแล้วจะถูกข้าม ไม่ซ้ำ</p>

      <section className={`${css.box} ${s.step}`}>
        <div className={s.stepHead}><span className={s.num}>1</span><div><b>เลือกไฟล์{info.l}</b><small>{info.d}</small></div></div>
        <div className={s.drop} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); }}>
          <input ref={input} type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(e) => pick(e.target.files?.[0])} hidden />
          {book && file ? <p><b>{book.name}</b><br /><small>{book.sheets.length > 1 ? `${book.sheets.length} ชีต · ` : ''}{file.t.rows.length.toLocaleString()} แถว · {file.t.head.length} คอลัมน์</small></p>
            : <p><b>ลากไฟล์มาวางที่นี่</b><br /><small>หรือกดเลือกไฟล์ · รองรับ .xlsx และ .csv</small></p>}
          <div className={s.btns}>
            <button type="button" className="btn primary sm" onClick={() => input.current?.click()}>{file ? 'เปลี่ยนไฟล์' : 'เลือกไฟล์'}</button>
            <a className="btn soft sm" href="/api/admin/import" download>ดาวน์โหลดไฟล์ตัวอย่าง</a>
          </div>
        </div>
        {book && book.sheets.length > 1 && (
          <label className={s.mapRow}><span>ใช้ข้อมูลจากชีต</span>
            <select className="input" value={sheet} onChange={(e) => chooseSheet(kind, book, Number(e.target.value))}>
              {book.sheets.map((x, i) => <option key={i} value={i}>{x.name} ({x.t.rows.length.toLocaleString()} แถว)</option>)}
            </select>
            <small>ระบบเลือกชีตที่ตรงกับ{info.l}ให้แล้ว</small></label>
        )}
        <p className={s.tip}>ไฟล์เดียวมีครบทุกอย่างก็ได้ อัปครั้งเดียวแล้วกดเปลี่ยนแท็บด้านบนได้เลย · หลายชีต = ระบบเลือกชีตให้แต่ละแท็บเอง · ชีตเดียวที่มีทั้งลูกค้า สินค้า ยอดเงินในแถวเดียวกัน = ใช้ชีตเดียวกันได้ทุกแท็บ (รายการซ้ำระบบรวมให้)</p>
      </section>

      {file && (
        <section className={`${css.box} ${s.step}`}>
          <div className={s.stepHead}><span className={s.num}>2</span><div><b>จับคู่คอลัมน์</b><small>ช่องไหนในไฟล์ตรงกับข้อมูลอะไร · ที่ระบบเดาผิด เลือกใหม่ได้</small></div></div>
          <div className={s.map}>
            {fields.map((f) => {
              const i = map[f.key] ?? -1;
              return (
                <label key={f.key} className={s.mapRow}>
                  <span>{f.label}{f.req && <em> *</em>}</span>
                  <select className="input" value={i} onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })}>
                    <option value={-1}>— ไม่ใช้ —</option>
                    {file.t.head.map((h, j) => <option key={j} value={j}>{h}</option>)}
                  </select>
                  <small>{i >= 0 ? file.t.rows[0][i] || '(ว่าง)' : ''}</small>
                </label>
              );
            })}
          </div>
          {missing.length > 0 && <p className={`${css.note} ${css.warn}`}>ยังไม่ได้เลือกคอลัมน์: {missing.map((f) => f.label).join(', ')}</p>}
          {needOne && <p className={`${css.note} ${css.warn}`}>ต้องมีอย่างน้อยหนึ่งคอลัมน์: ชื่อผู้ใช้ อีเมล เบอร์ ชื่อ หรือรหัสลูกค้า</p>}

          {kind === 'products' && (
            <div className={css.sect}><b>สินค้าใหม่ที่นำเข้า</b>
              <label className={s.check}><input type="checkbox" checked={opt.active} onChange={(e) => setOpt({ ...opt, active: e.target.checked })} /> เปิดขายทันที <small>(ไม่ติ๊ก = ซ่อนไว้ก่อน ตรวจราคาแล้วค่อยเปิด)</small></label>
              <label className={s.mapRow}><span>วิธีส่งของ</span>
                <select className="input" value={opt.fulfillment} onChange={(e) => setOpt({ ...opt, fulfillment: e.target.value as 'manual' | 'stock' })}>
                  <option value="manual">แอดมินส่งเอง / ผ่าน API ร้านส่ง</option>
                  <option value="stock">ส่งอัตโนมัติจากสต็อก (ต้องเติมสต็อกทีหลัง)</option>
                </select></label>
            </div>)}
          {kind === 'customers' && (
            <div className={css.sect}><b>ลูกค้าที่มีชื่อนี้ในร้านแล้ว</b>
              <label className={s.check}><input type="checkbox" checked={opt.update_balance} onChange={(e) => setOpt({ ...opt, update_balance: e.target.checked })} /> ตั้งยอดเงินตามไฟล์ <small>(ไม่ติ๊ก = ข้ามไป ไม่แตะยอดเดิม)</small></label>
            </div>)}
          {kind === 'renewals' && (
            <div className={css.sect}><b>แพ็กเกจ</b>
              <label className={s.mapRow}><span>ถ้าในไฟล์ไม่มี / หาไม่เจอ ใช้</span>
                <select className="input" value={opt.option_id} onChange={(e) => setOpt({ ...opt, option_id: e.target.value })}>
                  <option value="">— ไม่ใส่ (เลือกทีหลังในหน้าต่อเมล) —</option>
                  {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select></label>
            </div>)}
        </section>
      )}

      {file && (
        <section className={`${css.box} ${s.step}`}>
          <div className={s.stepHead}><span className={s.num}>3</span><div><b>ตรวจตัวอย่าง แล้วนำเข้า</b><small>แสดง {Math.min(5, rows.length)} แถวแรกจาก {rows.length.toLocaleString()} แถว</small></div></div>
          <div className={s.scroll}>
            <table className={css.tbl}>
              <thead><tr>{fields.filter((f) => (map[f.key] ?? -1) >= 0).map((f) => <th key={f.key}>{f.label}</th>)}</tr></thead>
              <tbody>{rows.slice(0, 5).map((r, i) => <tr key={i}>{fields.filter((f) => (map[f.key] ?? -1) >= 0).map((f) => <td key={f.key}>{f.key === 'password' && r[f.key] ? '••••••' : r[f.key]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className={s.go}>
            {busy ? (
              <div className={s.prog}><div><i style={{ width: `${Math.round((busy.done / Math.max(1, busy.total)) * 100)}%` }} /></div><small>กำลังนำเข้า {busy.done.toLocaleString()} / {busy.total.toLocaleString()} แถว — อย่าปิดหน้านี้</small></div>
            ) : (
              <button type="button" className="btn primary" disabled={!!missing.length || needOne} onClick={run}>นำเข้า {rows.length.toLocaleString()} แถว</button>
            )}
          </div>
        </section>
      )}

      {result && (
        <section className={`${css.box} ${s.step}`}>
          <div className={s.stepHead}><span className={s.num}>{result.errors.length ? '!' : '✓'}</span><div><b>นำเข้าเสร็จแล้ว</b><small>{book?.name}{book && book.sheets.length > 1 ? ` · ชีต ${file?.name}` : ''}</small></div></div>
          <div className={s.sum}>
            <div><small>{ADDED[kind]}</small><b>{result.added.toLocaleString()}</b></div>
            {UPDATED[kind] && <div><small>{UPDATED[kind]}</small><b>{result.updated.toLocaleString()}</b></div>}
            <div><small>ข้าม (มีอยู่แล้ว)</small><b>{result.skipped.toLocaleString()}</b></div>
            <div className={result.errors.length ? s.bad : ''}><small>ไม่ผ่าน</small><b>{result.errors.length.toLocaleString()}</b></div>
          </div>
          {result.notes.map((n) => <p key={n} className={css.note}>{n}</p>)}
          {result.errors.length > 0 && <pre className={css.code}>{result.errors.join('\n')}</pre>}
        </section>
      )}
    </div>
  );
}
