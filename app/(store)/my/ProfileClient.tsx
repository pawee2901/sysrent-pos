'use client';
import { LineIcon } from '@/components/LineIcon';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';
import { to } from '@/lib/routes';

/** หัวโปรไฟล์: รูป (เปลี่ยน / เอาออก) · ชื่อ · ป้าย · แก้ช่องทางติดต่อ + อีเมล */
export function ProfileClient({ username, contact, email, mailOn, guest, since, avatar: avatarInit, badges }: {
  username: string; contact: string; email: string; mailOn: boolean; guest: boolean; since: string; avatar: string; badges: string[];
}) {
  const router = useRouter();
  const [avatar, setAvatar] = useState(avatarInit);
  const [f, setF] = useState({ contact, email });
  const [busy, setBusy] = useState(false);
  const pic = useRef<HTMLInputElement>(null);
  const changed = f.contact.trim() !== contact || f.email.trim().toLowerCase() !== email;

  async function upload(fl?: File) {
    if (!fl) return;
    const fd = new FormData(); fd.append('file', fl);
    setBusy(true);
    const r = await api<{ url: string }>('/api/auth/avatar', fd);
    setBusy(false);
    if (!r.ok) { notify(r.error, 'error'); return; }
    setAvatar(r.data.url); notify('เปลี่ยนรูปโปรไฟล์แล้ว'); router.refresh();
  }
  async function removePic() {
    setBusy(true);
    const r = await api('/api/auth/avatar', undefined, 'DELETE');
    setBusy(false);
    if (!r.ok) { notify(r.error, 'error'); return; }
    setAvatar(''); router.refresh();
  }
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const r = await api('/api/auth/profile', { contact: f.contact.trim() });
    const m = r.ok && mailOn && f.email.trim() && f.email.trim().toLowerCase() !== email ? await api('/api/auth/email', { email: f.email.trim() }) : r;
    setBusy(false);
    if (!m.ok) { notify(m.error, 'error'); return; }
    notify('บันทึกข้อมูลแล้ว'); router.refresh();
  }

  return (
    <section className="card pf-head">
      <div className="pf-top">
        <button type="button" className="pf-av" onClick={() => pic.current?.click()} disabled={busy} aria-label="เปลี่ยนรูปโปรไฟล์">
          {avatar ? <img src={avatar} alt="" /> : <span>{username.slice(0, 1).toUpperCase()}</span>}<i aria-hidden><LineIcon icon="📷" size={15} /></i>
        </button>
        <input ref={pic} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ''; }} />
        <div className="pf-name">
          <h1>{contact || username}</h1>
          <span className="muted">@{username}{since && ` · สมาชิกตั้งแต่ ${since}`}</span>
          {badges.length > 0 && <div className="pf-badges">{badges.map((b) => <span key={b} className="pill accent plain">{b}</span>)}</div>}
          <div className="pf-pic-acts">
            <button type="button" className="btn sm" disabled={busy} onClick={() => pic.current?.click()}>{avatar ? 'เปลี่ยนรูป' : 'ตั้งรูปโปรไฟล์'}</button>
            {avatar && <button type="button" className="btn ghost sm" disabled={busy} onClick={removePic}>เอารูปออก</button>}
          </div>
        </div>
      </div>
      {guest && <p className="pf-guest">คุณใช้บัญชีชั่วคราว (ซื้อแบบไม่สมัคร) · <a href={to('/my/password')}>ตั้งชื่อผู้ใช้ + รหัสผ่าน</a> เพื่อเข้าดูของที่ซื้อจากเครื่องอื่นได้</p>}
      {/* ข้อมูลติดต่อ: พับไว้ (มือถือหน้าไม่ยาว) · ยังไม่มีข้อมูล = กางให้กรอก */}
      <details className="pf-edit" open={!contact}>
      <summary><span aria-hidden><LineIcon icon="✏️" size={16} /></span>แก้ไขข้อมูลติดต่อ<small>{contact || 'ยังไม่ได้ใส่'}{mailOn && email ? ` · ${email}` : ''}</small></summary>
      <form className="pf-form" onSubmit={save}>
        <label className="field"><span>LINE ID หรือเบอร์โทร (ไว้ให้ร้านติดต่อ)</span><input className="input" value={f.contact} maxLength={60} placeholder="เช่น line: mook99" onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>
        {mailOn && <label className="field"><span>อีเมลรับแจ้งเตือน</span><input className="input" type="email" value={f.email} maxLength={120} placeholder="you@email.com" onChange={(e) => setF({ ...f, email: e.target.value })} /></label>}
        <button type="submit" className="btn primary" disabled={busy || !changed}>{busy ? 'กำลังบันทึก…' : 'บันทึกข้อมูล'}</button>
      </form>
      </details>
    </section>
  );
}
