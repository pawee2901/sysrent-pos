'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useCart } from '@/components/Cart';
import { LineIcon } from '@/components/LineIcon';

type O = { id: string; name: string; price: number; max: number };
/**
 * ปุ่ม "เพิ่ม" บนการ์ดสินค้า (การ์ดใหญ่ 2 ปุ่ม)
 * มีแพ็กเกจเดียวที่ซื้อได้ = ใส่ตะกร้าเลย · หลายแพ็กเกจ = ไปหน้าสินค้าให้เลือกก่อน
 */
export function CardAdd({ href, product, options }: { href: string; product: { id: string; name: string; image: string; template: string; ask: string }; options: O[] }) {
  const cart = useCart();
  const router = useRouter();
  const [done, setDone] = useState(false);
  const out = options.length === 0;
  return (
    <button type="button" className="pcard-add" disabled={out} aria-label="ใส่ตะกร้า" onClick={(e) => {
      e.preventDefault(); e.stopPropagation();
      if (options.length !== 1) { router.push(href); return; }
      const o = options[0];
      cart.add({ optionId: o.id, productId: product.id, name: product.name, option: o.name, price: o.price, qty: 1, image: product.image, template: product.template, maxQty: o.max, ask: product.ask || undefined });
      setDone(true); setTimeout(() => setDone(false), 1600);
    }}>{done ? '✓ เพิ่มแล้ว' : <><LineIcon icon="🛒" size={16} /> เพิ่ม</>}</button>
  );
}
