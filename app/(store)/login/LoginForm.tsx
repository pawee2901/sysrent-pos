'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/components/Cart';
import { to } from '@/lib/routes';
import { HumanCheck, humanCheckOn } from '@/components/HumanCheck';
import type { Flow } from '@/lib/flow';
import Link from 'next/link';

/** เข้าสู่ระบบ / สมัครสมาชิกของร้าน (ชื่อผู้ใช้หรืออีเมล + รหัสผ่าน · ไม่ต้องยืนยันอีเมล) */
export function LoginForm({ flow }: { flow: Flow }) {
  const router = useRouter();
  const params = useSearchParams();
  const [mode, setMode] = useState<'login' | 'register'>(params.get('m') === 'register' ? 'register' : 'login');
  const [f, setF] = useState({ username: '', password: '', password2: '', contact: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [human, setHuman] = useState('');
  const [retry, setRetry] = useState(0);
  const next = (() => { const n = params.get('next') ?? (flow.after || '/'); return /^\/(?![/\\])[\w\-/?=&.%]*$/.test(n) ? n : '/'; })();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === 'register' && f.password !== f.password2) { setErr('รหัสผ่านสองช่องไม่ตรงกัน'); return; }
    setBusy(true); setErr('');
    const r = await api<{ admin?: boolean }>(`/api/auth/${mode}`, { username: f.username.trim().toLowerCase(), password: f.password, contact: f.contact.trim(), email: f.email.trim(), turnstile: human });
    setBusy(false);
    if (!r.ok) { setErr(r.error); setRetry((n) => n + 1); return; }
    // บัญชีหลังบ้านของร้าน → ไปหลังบ้านเลย
    if (r.data.admin) { window.location.href = to('/admin'); return; }
    router.replace(next); router.refresh();
  }

  return (
    <div style={{ maxWidth: 420, margin: '20px auto' }}>
      <div className="card card-pad">
        <div className="seg-tabs" role="tablist" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 18 }}>
          {(['login', 'register'] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={mode === m} className={`btn ${mode === m ? 'primary' : ''}`} onClick={() => { setMode(m); setErr(''); }}>{m === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</button>
          ))}
        </div>
        <form onSubmit={submit} style={{ display: 'grid', gap: 12 }}>
          <label className="field"><span>{mode === 'register' ? 'ชื่อผู้ใช้' : 'ชื่อผู้ใช้ หรืออีเมล'}</span><input className="input" autoComplete="username" value={f.username} maxLength={mode === 'register' ? 20 : 120} placeholder={mode === 'register' ? 'a-z, 0-9, _ (3–20 ตัว)' : 'ชื่อผู้ใช้ หรืออีเมลที่ใช้สมัคร'} onChange={(e) => setF({ ...f, username: mode === 'register' ? e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') : e.target.value })} required /></label>
          <label className="field"><span>รหัสผ่าน</span><input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} maxLength={72} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
          {mode === 'register' && <>
            <label className="field"><span>ยืนยันรหัสผ่าน</span><input className="input" type="password" autoComplete="new-password" value={f.password2} maxLength={72} onChange={(e) => setF({ ...f, password2: e.target.value })} required /></label>
            {flow.contact !== 'off' && <label className="field"><span>LINE ID หรือเบอร์โทร (ไว้ให้ร้านติดต่อ){flow.contact === 'required' && <b style={{ color: 'var(--bad)' }}> *</b>}</span><input className="input" value={f.contact} maxLength={60} placeholder={flow.contact === 'required' ? 'จำเป็นต้องกรอก' : 'ไม่บังคับ'} required={flow.contact === 'required'} onChange={(e) => setF({ ...f, contact: e.target.value })} /></label>}
            {flow.email !== 'off' && <label className="field"><span>อีเมล (ใช้เข้าสู่ระบบได้ · รับแจ้งเตือนเมื่อร้านส่งสินค้า){flow.email === 'required' && <b style={{ color: 'var(--bad)' }}> *</b>}</span><input className="input" type="email" autoComplete="email" value={f.email} maxLength={120} placeholder={flow.email === 'required' ? 'จำเป็นต้องกรอก' : 'ไม่บังคับ'} required={flow.email === 'required'} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>}
          </>}
          <HumanCheck onToken={setHuman} nonce={retry} />
          {err && <p style={{ color: 'var(--bad)', margin: 0 }} role="alert">{err}</p>}
          <button type="submit" className="btn primary lg block" disabled={busy || (humanCheckOn && !human)}>{busy ? 'กำลังดำเนินการ…' : mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</button>
        </form>
        {flow.guest && <p className="muted" style={{ margin: '14px 0 0', fontSize: 14, textAlign: 'center' }}>ไม่อยากสมัคร? <Link href="/" style={{ color: 'var(--accent)', fontWeight: 700 }}>เลือกสินค้าแล้วกดซื้อได้เลย</Link></p>}
      </div>
    </div>
  );
}
