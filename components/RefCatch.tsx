'use client';
import { useEffect } from 'react';

/** ลิงก์ชวนเพื่อน (?inv=ชื่อผู้ใช้) → จำไว้ 30 วัน · สมัครสมาชิกเมื่อไหร่ ระบบรู้ว่าใครชวนมา */
export function RefCatch() {
  useEffect(() => {
    const r = new URLSearchParams(location.search).get('inv')?.toLowerCase() ?? '';
    if (/^[a-z0-9_]{3,20}$/.test(r) && !document.cookie.split('; ').some((c) => c.startsWith('inv='))) {
      document.cookie = `inv=${r}; path=/; max-age=${30 * 86400}; samesite=lax`;
    }
  }, []);
  return null;
}
