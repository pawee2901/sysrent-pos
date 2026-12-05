'use client';
import { useEffect, useState } from 'react';

const key = (slug: string) => `sr-mode:${slug}`;

/** สคริปต์ก่อนวาดหน้า: ใส่โหมดที่ลูกค้าเลือกไว้ทันที (ไม่กระพริบ) — วางเป็นลูกตัวแรกของ .store */
export function ModeScript({ slug }: { slug: string }) {
  const s = slug.replace(/[^a-z0-9-]/g, '');
  return <script dangerouslySetInnerHTML={{ __html: `try{var m=localStorage.getItem('${key(s)}');if(m==='dark'||m==='light')document.currentScript.parentElement.setAttribute('data-mode',m)}catch(e){}` }} />;
}

/** ปุ่มสลับโหมดมืด / สว่าง บนหัวเว็บ (จำค่าไว้ในเครื่องลูกค้า) */
export function ModeToggle({ slug }: { slug: string }) {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const el = document.querySelector('.store') as HTMLElement | null;
    if (!el) return;
    const m = el.getAttribute('data-mode');
    if (m) { setDark(m === 'dark'); return; }
    // ยังไม่เคยเลือก: ดูจากสีพื้นของธีมว่ามืดหรือสว่าง
    const rgb = getComputedStyle(document.body).backgroundColor.match(/\d+/g)?.map(Number) ?? [255, 255, 255];
    setDark((rgb[0] * 299 + rgb[1] * 587 + rgb[2] * 114) / 1000 < 128);
  }, []);
  function flip() {
    const el = document.querySelector('.store') as HTMLElement | null;
    if (!el) return;
    const next = dark ? 'light' : 'dark';
    el.setAttribute('data-mode', next);
    try { localStorage.setItem(key(slug), next); } catch { /* โหมดส่วนตัว */ }
    setDark(!dark);
  }
  return (
    <button type="button" className="mode-btn" onClick={flip} aria-label={dark ? 'เปลี่ยนเป็นโหมดสว่าง' : 'เปลี่ยนเป็นโหมดมืด'} title={dark ? 'โหมดสว่าง' : 'โหมดมืด'}>
      <span aria-hidden>{dark === null ? '◐' : dark ? '☀️' : '🌙'}</span>
    </button>
  );
}
