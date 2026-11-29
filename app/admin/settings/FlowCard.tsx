'use client';
import { useState } from 'react';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';
import type { FieldMode, Flow } from '@/lib/flow';

export type FlowInit = { ready: boolean; value: Flow; categories: string[]; pages: { slug: string; title: string }[] };

const MODES: [FieldMode, string][] = [['off', 'ไม่ถาม'], ['optional', 'ไม่บังคับ'], ['required', 'บังคับกรอก']];

/** ขั้นตอนสมัคร · สั่งซื้อ: ซื้อได้เลยไม่ต้องสมัคร · ช่องตอนสมัคร · หน้าหลังล็อกอิน */
export function FlowCard({ init }: { init: FlowInit }) {
  const [f, setF] = useState<Flow>(init.value);
  const [busy, setBusy] = useState(false);
  const changed = JSON.stringify(f) !== JSON.stringify(init.value);
  async function save() {
    setBusy(true);
    const r = await api('/api/admin/settings', { action: 'flow', ...f });
    setBusy(false);
    if (r.ok) notify('บันทึกแล้ว'); else notify(r.error, 'error');
  }
  const seg = (k: 'contact' | 'email') => (
    <div className="ap-picks">{MODES.map(([m, l]) => <button key={m} type="button" className={`ap-pick${f[k] === m ? ' on' : ''}`} onClick={() => setF({ ...f, [k]: m })}>{l}</button>)}</div>
  );
  // ขั้นตอนที่ลูกค้าเจอ (สรุปให้เห็นภาพ)
  const steps = [
    f.guest ? 'เข้าร้าน (ไม่ต้องล็อกอิน)' : 'สมัคร / ล็อกอิน',
    f.after === '/#cat' ? 'หน้ารวมสินค้า' : f.after.startsWith('/?c=') ? `หมวด ${decodeURIComponent(f.after.slice(4, -4))}` : f.after.startsWith('/s/') ? `หน้า ${init.pages.find((p) => `/s/${p.slug}` === f.after)?.title ?? f.after}` : 'หน้าแรก',
    'กดสินค้า → เลือกแพ็กเกจ (วัน / เดือน)', 'ซื้อเลย → จ่ายเงิน · หรือใส่ตะกร้า',
  ];
  return (
    <section className="card">
      <div className="card-head"><h2>ขั้นตอนสมัคร · สั่งซื้อ</h2><button type="button" className="btn primary sm" disabled={busy || !init.ready || !changed} onClick={save}>{busy ? 'กำลังบันทึก…' : 'บันทึกส่วนนี้'}</button></div>
      <div className="form">
        {!init.ready && <p style={{ color: 'var(--warn)', margin: 0 }}>⚠️ ต้องรัน SQL <code>0062_shop_flow.sql</code> ใน Supabase ก่อน</p>}
        <ol className="flow-steps">{steps.map((s, i) => <li key={i}><i>{i + 1}</i>{s}</li>)}</ol>

        <label className="flow-guest">
          <input type="checkbox" checked={f.guest} onChange={(e) => setF({ ...f, guest: e.target.checked })} />
          <span><b>ซื้อได้เลย ไม่ต้องสมัครสมาชิก</b><small>ลูกค้ากดซื้อได้ทันที ระบบสร้างบัญชีชั่วคราวให้เอง (ดูรหัส / ประวัติการซื้อได้ในเครื่องนั้น) · ลูกค้าตั้งชื่อผู้ใช้กับรหัสผ่านทีหลังได้ที่เมนู &quot;ตั้งรหัสผ่าน&quot;</small></span>
        </label>

        <div className="field"><span>ตอนสมัครสมาชิก ถาม LINE ID / เบอร์โทร</span>{seg('contact')}</div>
        <div className="field"><span>ตอนสมัครสมาชิก ถามอีเมล</span>{seg('email')}</div>
        <small className="faint" style={{ fontSize: 12 }}>ชื่อผู้ใช้ + รหัสผ่าน ต้องมีเสมอ · ช่องที่ &quot;บังคับกรอก&quot; ลูกค้าต้องใส่ถึงจะสมัครได้</small>

        <label className="field"><span>ล็อกอิน / สมัครเสร็จแล้วไปหน้า</span>
          <select className="input" value={f.after} onChange={(e) => setF({ ...f, after: e.target.value })}>
            <option value="">หน้าแรกของร้าน</option>
            <option value="/#cat">หน้ารวมสินค้าทั้งหมด</option>
            {init.categories.length > 0 && <optgroup label="หมวดสินค้า">{init.categories.map((c) => <option key={c} value={`/?c=${encodeURIComponent(c)}#cat`}>หมวด {c}</option>)}</optgroup>}
            {init.pages.length > 0 && <optgroup label="หน้าเพิ่มเติม (จัดหน้าร้าน)">{init.pages.map((p) => <option key={p.slug} value={`/s/${p.slug}`}>{p.title}</option>)}</optgroup>}
          </select>
          <small className="faint" style={{ fontSize: 12 }}>ถ้าลูกค้าถูกพาไปล็อกอินระหว่างซื้อ จะกลับไปหน้าที่กำลังซื้ออยู่เหมือนเดิม</small></label>
      </div>
    </section>
  );
}
