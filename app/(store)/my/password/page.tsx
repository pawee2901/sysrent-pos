import { loginUrl } from '@/lib/routes';
import { redirect } from 'next/navigation';
import { getCustomer } from '@/lib/auth';
import { PasswordForm, ClaimForm } from './PasswordForm';
import { isGuest } from '@/lib/flow';

export const dynamic = 'force-dynamic';

/** เปลี่ยนรหัสผ่านของลูกค้า */
export default async function Password() {
  const me = await getCustomer();
  if (!me) redirect(loginUrl('/my/password'));
  return (
    <div style={{ maxWidth: 420, margin: '20px auto' }}>
      {isGuest(me.username) ? <>
        <div className="sec-head"><h1 style={{ fontSize: 26 }}>ตั้งบัญชีของคุณ</h1></div>
        <div className="card card-pad"><p className="muted" style={{ marginTop: 0, fontSize: 14 }}>ตอนนี้คุณใช้บัญชีชั่วคราว <b>@{me.username}</b> (ซื้อแบบไม่สมัคร) · ตั้งชื่อผู้ใช้กับรหัสผ่าน เพื่อเข้าดูประวัติการซื้อจากเครื่องอื่นได้ ของที่ซื้อไว้ยังอยู่ครบ</p><ClaimForm /></div>
      </> : <>
        <div className="sec-head"><h1 style={{ fontSize: 26 }}>ตั้งรหัสผ่าน</h1><span className="muted" style={{ fontSize: 14 }}>@{me.username}</span></div>
        <div className="card card-pad"><PasswordForm /></div>
      </>}
    </div>
  );
}
