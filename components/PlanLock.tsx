import { LineIcon } from '@/components/LineIcon';
import { FEATURE_LABEL, PLAN_LABEL, minPlan, type Feature } from '@/lib/plan';

/** หน้า / ส่วนที่แพ็กเกจปัจจุบันยังใช้ไม่ได้ */
export function PlanLock({ feature }: { feature: Feature }) {
  const p = minPlan(feature);
  return (
    <div className="card plan-lock">
      <div className="plan-lock-ic"><LineIcon icon="🔒" size={16} /></div>
      <h2>{FEATURE_LABEL[feature]}</h2>
      <p className="muted">ฟังก์ชันนี้อยู่ในแพ็กเกจ {PLAN_LABEL[p]} ขึ้นไป</p>
      <a className="btn primary" href="https://sysrent.shop" target="_blank" rel="noopener noreferrer">อัปเกรดที่ sysrent.shop</a>
    </div>
  );
}
