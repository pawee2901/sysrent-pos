import { Suspense } from 'react';
import { getShop } from '@/lib/shop';
import { shopFlow } from '@/lib/flow-server';
import { googleOn } from '@/lib/google-auth';
import { LoginForm } from './LoginForm';

export const dynamic = 'force-dynamic';

/** เข้าสู่ระบบ / สมัครสมาชิก — ช่องตอนสมัคร + หน้าหลังล็อกอิน ตามที่ร้านตั้ง (ขั้นตอนสมัคร · สั่งซื้อ) */
export default async function Login() {
  const shop = (await getShop())!;
  const flow = await shopFlow(shop.id);
  return <Suspense><LoginForm flow={flow} google={googleOn()} /></Suspense>;
}
