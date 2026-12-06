import { Globe, X } from 'lucide-react';
import { ORDER_TYPES } from '../lib/orderStatus';

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
};

// Thông báo đơn web mới, nằm trong khung xếp chồng chung ở App (cùng cột với
// cảnh báo máy in — A10/C4 audit 06/12). KHÔNG tự tắt sau 10 phút như trước
// (A1): đơn chưa ai nhận thì thông báo còn đó, và App tự hiện lại định kỳ trong
// giờ mở quán. Bấm vào thẻ = ĐÃ NHẬN đơn + mở đúng thẻ đơn ở Chờ xử lý (B1).
export default function OnlineOrderAlert({ alerts, onOpen, onDismiss }) {
  if (!alerts.length) return null;
  return (
    <>
      {alerts.slice(0, 3).map((o) => (
        <div
          key={o.id}
          role="alert"
          className="staff-float pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-blue-500 bg-card py-2.5 pl-4 pr-2"
        >
          <Globe size={20} className="shrink-0 text-blue-500" />
          <button onClick={() => onOpen(o)} className="min-w-0 flex-1 text-left">
            <span className="block text-sm font-bold text-slate-900">
              Đơn online mới #{o.number} · {o.customer?.name}
            </span>
            <span className="block text-xs text-slate-500">
              {ORDER_TYPES[o.type === 'delivery' ? 'delivery' : 'pickup'].label} {o.deliverAt ? hhmm(o.deliverAt) : ''} · bấm để nhận đơn và mở đúng thẻ đơn
            </span>
          </button>
          <button onClick={() => onDismiss(o.id)} className="shrink-0 rounded-lg p-2 text-slate-500 active:bg-slate-100" aria-label="Đóng thông báo">
            <X size={18} />
          </button>
        </div>
      ))}
    </>
  );
}
