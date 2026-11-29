'use client';
import { useState } from 'react';
import { api } from '@/components/Cart';
import { notify } from '@/components/dialog';
import { FloatingFx } from '@/components/FloatingFx';
import { FestivalFx } from '@/components/FestivalFx';
import { LoaderMark } from '@/components/PageLoader';
import { EFFECTS, EFFECT_GROUPS, FEST, FESTIVALS, FONTS, LOADERS, LOADER_GROUPS, allFontsHref, festOf, fontStack } from '@/lib/appearance';
import { MUSIC_HINT, parseMusic } from '@/lib/music';
import { HOVER_FX } from '@/lib/hover-fx';
import { HoverFx } from '@/components/HoverFx';

export type AppearanceInit = { enabled: boolean; ready: boolean; font: string; effect: string; loader: string; music_url: string; hover?: string; hoverReady?: boolean };

/** ฟอนต์ · เอฟเฟกต์ลอย · เอฟเฟกต์รอโหลด · เพลงในเว็บ */
export function AppearanceCard({ init, logo }: { init: AppearanceInit; logo: string }) {
  const [f, setF] = useState({ font: init.font, effect: init.effect, loader: init.loader, music_url: init.music_url });
  const [busy, setBusy] = useState(false);
  const [hover, setHover] = useState(init.hover ?? 'theme');
  const hoverInfo = HOVER_FX.find((x) => x[0] === hover);
  const badMusic = !!f.music_url.trim() && !parseMusic(f.music_url);

  async function save() {
    setBusy(true);
    const r = await api('/api/admin/settings', { action: 'appearance', ...f });
    // เอฟเฟกต์ตอนชี้เมาส์ (คอลัมน์แยก · ยังไม่รัน 0059 = แจ้งเตือนแต่ส่วนอื่นบันทึกแล้ว)
    const h = r.ok && hover !== (init.hover ?? 'theme') ? await api('/api/admin/settings', { action: 'hover', hover_fx: hover }) : r;
    setBusy(false);
    if (h.ok) notify('บันทึกแล้ว เปิดหน้าร้านดูได้เลย'); else notify(h.error, 'error');
  }

  return (
    <section className="card">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href={allFontsHref} precedence="default" />
      <div className="card-head"><h2>ฟอนต์ · เพลง · เอฟเฟกต์</h2><button type="button" className="btn primary sm" disabled={busy || !init.ready || !init.enabled || badMusic} onClick={save}>{busy ? 'กำลังบันทึก…' : 'บันทึกส่วนนี้'}</button></div>
      <div className="form">
        {!init.enabled && <p style={{ margin: 0, fontWeight: 600 }}>🔒 ลองเลือกดูตัวอย่างได้ · ติดต่อ sysrent.shop เพื่อเปิดใช้งาน</p>}
        {!init.ready && <p style={{ color: 'var(--warn)', margin: 0 }}>⚠️ ต้องรัน SQL <code>0022_shop_appearance.sql</code> ใน Supabase ก่อน</p>}

        <div className="field"><span>ฟอนต์ตัวหนังสือ</span>
          <div className="ap-fonts">
            <button type="button" className={`ap-font${!f.font ? ' on' : ''}`} onClick={() => setF({ ...f, font: '' })}><b>ตามธีม</b><small>ฟอนต์เริ่มต้นของธีม</small></button>
            {FONTS.map((x) => (
              <button key={x.key} type="button" className={`ap-font${f.font === x.key ? ' on' : ''}`} style={{ fontFamily: fontStack(x.family) }} onClick={() => setF({ ...f, font: x.key })}><b>ร้านของฉัน</b><small>{x.name}</small></button>
            ))}
          </div></div>

        <div className="field"><span>เอฟเฟกต์ลอย</span>
          <div className="ap-picks"><button type="button" className={`ap-pick${f.effect === 'none' ? ' on' : ''}`} onClick={() => setF({ ...f, effect: 'none' })}>ไม่มี</button></div>
          {EFFECT_GROUPS.map(([g, keys]) => <div key={g} className="ap-group"><small>{g}</small><div className="ap-picks">{keys.map((k) => { const e = EFFECTS.find((x) => x[0] === k); return e && <button key={k} type="button" className={`ap-pick${f.effect === k ? ' on' : ''}`} onClick={() => setF({ ...f, effect: k })}>{e[2]} {e[1]}</button>; })}</div></div>)}
          {f.effect !== 'none' && !festOf(f.effect) && <div className="ap-preview"><FloatingFx effect={f.effect} contained /></div>}
        </div>

        <div className="field"><span>ธีมเทศกาล (รูปฉากเต็มหน้าร้าน + เอฟเฟกต์ขยับ · ใช้แทนเอฟเฟกต์ลอย)</span>
          <div className="ap-picks">{FESTIVALS.map(([k, l, icon]) => <button key={k} type="button" className={`ap-pick${f.effect === FEST + k ? ' on' : ''}`} onClick={() => setF({ ...f, effect: f.effect === FEST + k ? 'none' : FEST + k })}>{icon} {l}</button>)}</div>
          {festOf(f.effect) && <div className="ap-preview tall"><FestivalFx code={festOf(f.effect)!} contained /></div>}
        </div>

        <div className="field"><span>เอฟเฟกต์ตอนชี้เมาส์ที่กล่อง (การ์ดสินค้า · การ์ดหมวด · การ์ดลิงก์ · รูปโปร)</span>
          {init.hoverReady === false && <small style={{ color: 'var(--warn)' }}>⚠️ ต้องรัน SQL <code>0059_hover_fx.sql</code> ใน Supabase ก่อน ถึงจะบันทึกส่วนนี้ได้</small>}
          <div className="ap-picks">{HOVER_FX.map(([k, l, icon]) => <button key={k} type="button" className={`ap-pick${hover === k ? ' on' : ''}`} onClick={() => setHover(k)}>{icon} {l}</button>)}</div>
          <div className="ap-preview hv-demo-wrap">
            <HoverFx kind={hover} />
            <div className="store hv-demo" data-hover={hover}>
              {['🎬 Netflix', '▶️ YouTube', '🎵 Spotify'].map((x, i) => <div key={x} className="hv-demo-card"><span className="hv-demo-img">{x.split(' ')[0]}</span><b>{x.split(' ')[1]}</b><small>฿{[99, 59, 49][i]}</small></div>)}
            </div>
            <small className="hv-demo-tip">👆 เอาเมาส์ชี้ที่กล่องเพื่อลอง · {hoverInfo?.[3]}</small>
          </div>
        </div>

        <div className="field"><span>เอฟเฟกต์รอโหลด (ตอนเปิดเว็บ)</span>
          <div className="ap-picks"><button type="button" className={`ap-pick${f.loader === 'none' ? ' on' : ''}`} onClick={() => setF({ ...f, loader: 'none' })}>ไม่มี</button></div>
          {LOADER_GROUPS.map(([g, keys]) => <div key={g} className="ap-group"><small>{g}</small><div className="ap-picks">{keys.map((k) => { const e = LOADERS.find((x) => x[0] === k); return e && <button key={k} type="button" className={`ap-pick${f.loader === k ? ' on' : ''}`} onClick={() => setF({ ...f, loader: k })}>{e[1]}</button>; })}</div></div>)}
          {f.loader !== 'none' && <div className="ap-preview center"><LoaderMark kind={f.loader} logo={logo} /></div>}
        </div>

        <label className="field"><span>เพลงในเว็บ (ไม่ใส่ = ไม่มีเพลง)</span>
          <input className="input" value={f.music_url} maxLength={500} placeholder="https://www.youtube.com/watch?v=..." onChange={(e) => setF({ ...f, music_url: e.target.value })} />
          <small className={badMusic ? '' : 'faint'} style={{ fontSize: 12, color: badMusic ? 'var(--bad)' : undefined }}>{badMusic ? 'ลิงก์นี้ใช้ไม่ได้ · ' : ''}{MUSIC_HINT} · เพลงเริ่มเมื่อลูกค้าแตะหน้าเว็บครั้งแรก และลูกค้ากดปิดได้</small></label>
      </div>
    </section>
  );
}
