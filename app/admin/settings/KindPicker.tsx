'use client';
import { useEffect, useRef, useState } from 'react';
import { BrandIcon } from '@/components/BrandIcon';
import { CONTACT_KINDS, type ContactKind } from '@/lib/contacts';

const KINDS = Object.keys(CONTACT_KINDS) as ContactKind[];

/** เลือกแอปของช่องทางติดต่อ: ปุ่ม + รายการมีโลโก้ (แทน select ธรรมดา) · คีย์บอร์ด ↑ ↓ Enter Esc ได้ */
export function KindPicker({ value, onChange }: { value: ContactKind; onChange: (k: ContactKind) => void }) {
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(KINDS.indexOf(value));
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', off);
    return () => document.removeEventListener('mousedown', off);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[hi]?.scrollIntoView({ block: 'nearest' }); }, [open, hi]);

  const pick = (k: ContactKind) => { onChange(k); setOpen(false); };
  function key(e: React.KeyboardEvent) {
    if (e.key === 'Escape') { setOpen(false); return; }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) { setOpen(true); setHi(KINDS.indexOf(value)); return; }
      setHi((h) => (h + (e.key === 'ArrowDown' ? 1 : -1) + KINDS.length) % KINDS.length);
    }
    if ((e.key === 'Enter' || e.key === ' ') && open) { e.preventDefault(); pick(KINDS[hi]); }
  }

  return (
    <div className="kp" ref={box} onKeyDown={key}>
      <button type="button" className={`input kp-btn${open ? ' on' : ''}`} aria-haspopup="listbox" aria-expanded={open} aria-label="แอป" onClick={() => { setOpen(!open); setHi(KINDS.indexOf(value)); }}>
        <BrandIcon kind={value} size={26} /><span>{CONTACT_KINDS[value].label}</span><i aria-hidden className="kp-caret" />
      </button>
      {open && (
        <ul className="kp-list" role="listbox" ref={list}>
          {KINDS.map((k, i) => (
            <li key={k} role="option" aria-selected={k === value} className={`${i === hi ? 'hi' : ''}${k === value ? ' sel' : ''}`} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); pick(k); }}>
              <BrandIcon kind={k} size={28} /><span>{CONTACT_KINDS[k].label}</span>{k === value && <b aria-hidden>✓</b>}
            </li>))}
        </ul>
      )}
    </div>
  );
}
