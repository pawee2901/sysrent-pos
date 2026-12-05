'use client';
import { useEffect } from 'react';

/**
 * Shown immediately while the next page loads, so a tap always gets a response.
 * กันค้าง: เปิดหน้าเว็บค้างไว้นานแล้วเว็บอัปเดตเวอร์ชันใหม่ ไฟล์ของเวอร์ชันเก่าโหลดไม่ได้ → วงหมุนค้างตลอด
 * ถ้ายังหมุนอยู่เกิน 8 วินาที = โหลดหน้านั้นใหม่ทั้งหน้า (หน้าละครั้งต่อการเปิดแท็บ กันวนรีโหลด)
 */
export function RouteLoading({ children }: { children?: React.ReactNode }) {
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const k = `rl:${location.pathname}${location.search}`;
        if (sessionStorage.getItem(k)) return;
        sessionStorage.setItem(k, '1');
      } catch { /* โหมดส่วนตัว: รีโหลดได้เลย */ }
      location.reload();
    }, 8000);
    return () => clearTimeout(t);
  }, []);
  return <div className="route-loading" role="status" aria-label="Loading">{children ?? <div className="pl-spin" />}</div>;
}
