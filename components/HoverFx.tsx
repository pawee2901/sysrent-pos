'use client';
import { useEffect } from 'react';

/** กล่องที่มีเอฟเฟกต์ตอนชี้ (ต้องตรงกับ CSS ใน app/globals.css) */
export const HOVER_TARGET = '.pcard, .hb-catcard, .hb-cat, .hb-link, .promo, .hv-demo-card';

/**
 * เอฟเฟกต์ที่ตามเมาส์ (tilt = เอียง 3 มิติ · spotlight = วงแสง): ตั้งตัวแปร --hx --hy --rx --ry บนกล่องที่ชี้อยู่
 * ฟังที่ document ครั้งเดียว (ไม่ต้องติดตัวฟังทุกกล่อง) · มือถือ / ลดการเคลื่อนไหว = ไม่ทำงาน
 */
export function HoverFx({ kind }: { kind: string }) {
  useEffect(() => {
    if (kind !== 'tilt' && kind !== 'spotlight') return;
    if (!matchMedia('(hover: hover)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let last: HTMLElement | null = null;
    const reset = (el: HTMLElement | null) => { el?.style.removeProperty('--rx'); el?.style.removeProperty('--ry'); };
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(HOVER_TARGET) as HTMLElement | null;
      if (el !== last) { reset(last); last = el; }
      if (!el || !el.closest(`[data-hover="${kind}"]`)) return;
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
      el.style.setProperty('--hx', `${(x * 100).toFixed(1)}%`);
      el.style.setProperty('--hy', `${(y * 100).toFixed(1)}%`);
      if (kind === 'tilt') { el.style.setProperty('--rx', `${((0.5 - y) * 14).toFixed(2)}deg`); el.style.setProperty('--ry', `${((x - 0.5) * 16).toFixed(2)}deg`); }
    };
    document.addEventListener('pointermove', move, { passive: true });
    return () => { document.removeEventListener('pointermove', move); reset(last); };
  }, [kind]);
  return null;
}
