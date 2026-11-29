import { PageFrame } from '@/components/PageFrame';

/** กล่องที่ร้านจัดเพิ่มในหน้านี้ (ตั้งค่า → จัดหน้าร้าน) */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <PageFrame page="product">{children}</PageFrame>;
}
