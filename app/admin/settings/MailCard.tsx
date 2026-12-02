'use client';
import { useState } from 'react';
import { api } from '@/components/Cart';
import { ask, notify } from '@/components/dialog';

/** multi = รัน 0067 แล้ว (เพิ่มได้หลายบัญชีตามแพ็ก) · limit = จำนวนสูงสุด (null = ไม่จำกัด) */
export type MailInit = { enabled: boolean; ready: boolean; multi: boolean; emails: string[]; limit: number | null; lockMsg: string; fullMsg: string };

/** Gmail ของร้าน สำหรับส่งอีเมลแจ้งลูกค้า · หลายบัญชี = ระบบผลัดกันส่ง (App Password เก็บแบบเข้ารหัส ไม่แสดงกลับมาที่หน้านี้) */
export function MailCard({ init }: { init: MailInit }) {
  const [list, setList] = useState(init.emails);
  const [email, setEmail] = useState(init.multi ? '' : init.emails[0] ?? '');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState('');

  const max = init.multi ? init.limit : 1;
  const full = max !== null && list.length >= max && !list.includes(email.trim().toLowerCase());

  async function call(key: string, body: object) {
    setBusy(key);
    const r = await api('/api/admin/settings', body);
    setBusy('');
    if (!r.ok) notify(r.error, 'error');
    return r.ok;
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    const em = email.trim().toLowerCase();
    if (!(await call('save', { action: 'mail', email: em, app_password: pass }))) return;
    setList((l) => (init.multi ? (l.includes(em) ? l : [...l, em]) : [em]));
    setPass('');
    if (init.multi) setEmail('');
    notify('เชื่อม Gmail แล้ว');
  }
  async function test(em: string) { if (await call(`t:${em}`, { action: 'mail_test', email: em })) notify(`ส่งอีเมลทดสอบไปที่ ${em} แล้ว`); }
  async function off(em: string) {
    if (!(await ask(`เลิกใช้ ${em} ส่งแจ้งเตือน?`, { ok: 'เลิกใช้', danger: true }))) return;
    if (await call(`o:${em}`, { action: 'mail_off', email: em })) { setList((l) => l.filter((x) => x !== em)); if (!init.multi) setEmail(''); notify('เลิกเชื่อมแล้ว'); }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>แจ้งลูกค้าทางอีเมล</h2>
        <span className={`pill ${list.length ? 'ok' : 'plain'}`}>{list.length ? `เชื่อมแล้ว ${list.length}${max !== null ? ` / ${max}` : ''} บัญชี` : 'ยังไม่เชื่อม'}</span>
      </div>
      <form className="form" onSubmit={save}>
        {!init.enabled && <p style={{ margin: 0, fontWeight: 600 }}>{init.lockMsg} · อัปเกรดที่ sysrent.shop</p>}
        {!init.ready && <p style={{ color: 'var(--warn)', margin: 0 }}>ต้องรัน SQL <code>0021_shop_mail.sql</code> ใน Supabase ก่อน</p>}
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          ส่งถึงลูกค้าเมื่อร้านส่งสินค้าสั่งทำ หรือคืนเงิน โดยใช้ Gmail ของร้าน ลูกค้าจะเห็นชื่อร้านเป็นผู้ส่ง
          {init.multi && ' · เชื่อมหลายบัญชี = ระบบผลัดกันส่ง ไม่ชนโควตาต่อวันของ Gmail'}
        </p>

        {init.multi && list.length > 0 && (
          <div style={{ display: 'grid', gap: 8 }}>
            {list.map((em) => (
              <div key={em} style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 12 }}>
                <b style={{ flex: 1, minWidth: 180, wordBreak: 'break-all' }}>{em}</b>
                <button type="button" className="btn sm" disabled={!!busy} onClick={() => test(em)}>{busy === `t:${em}` ? 'กำลังส่ง…' : 'ส่งทดสอบ'}</button>
                <button type="button" className="btn sm ghost" disabled={!!busy} onClick={() => off(em)}>เลิกใช้</button>
              </div>
            ))}
          </div>
        )}

        {full && init.enabled ? (
          <p style={{ margin: 0, color: 'var(--warn)', fontWeight: 600 }}>{init.fullMsg}</p>
        ) : (
          <>
            <div className="two">
              <label className="field"><span>{init.multi && list.length ? 'เพิ่ม Gmail อีกบัญชี' : 'อีเมล Gmail ของร้าน'}</span><input className="input" type="email" required maxLength={120} autoComplete="off" placeholder="shop@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
              <label className="field"><span>App Password {!init.multi && list.length > 0 && <small className="faint">(ใส่ใหม่เมื่อต้องการเปลี่ยน)</small>}</span><input className="input" type="password" required autoComplete="new-password" maxLength={40} placeholder="16 ตัวอักษร" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="submit" className="btn primary" disabled={!!busy || !init.ready || !init.enabled}>{busy === 'save' ? 'กำลังตรวจสอบ…' : init.multi ? (list.length ? '+ เพิ่ม Gmail' : 'เชื่อม Gmail') : list.length ? 'บันทึกใหม่' : 'เชื่อม Gmail'}</button>
              {!init.multi && list[0] && <button type="button" className="btn" disabled={!!busy} onClick={() => test(list[0])}>ส่งอีเมลทดสอบ</button>}
              {!init.multi && list[0] && <button type="button" className="btn ghost" disabled={!!busy} onClick={() => off(list[0])}>เลิกเชื่อม</button>}
            </div>
          </>
        )}
        {!init.multi && init.ready && init.enabled && (init.limit === null || init.limit > 1) && (
          <p className="faint" style={{ margin: 0, fontSize: 13 }}>แพ็กของร้านเชื่อม Gmail ได้หลายบัญชี · ต้องรัน SQL <code>0067_plan_tiers.sql</code> ก่อน</p>
        )}
        <details className="howto">
          <summary>วิธีเอา App Password (2 นาที)</summary>
          <ol>
            <li>เข้า <b>myaccount.google.com</b> ด้วย Gmail ของร้าน</li>
            <li>เปิด <b>การยืนยันแบบ 2 ขั้นตอน</b> (ถ้ายังไม่ได้เปิด)</li>
            <li>ค้นหาคำว่า <b>App passwords</b> ตั้งชื่ออะไรก็ได้ แล้วกดสร้าง</li>
            <li>คัดลอกรหัส 16 ตัวมาใส่ด้านบน แล้วกดเชื่อม Gmail</li>
          </ol>
          <p className="muted" style={{ fontSize: 13 }}>อย่าใช้รหัสผ่าน Gmail ปกติ · Gmail ส่งได้จำกัดต่อวันตามเงื่อนไขของ Google</p>
        </details>
      </form>
    </section>
  );
}
