import { useMemo, useState } from 'react';
import { Printer } from 'lucide-react';
import { sendPrepSheet } from '../lib/printQueue';
import { prepDelta, prepSellingRuns, prepSheet, prepWeeks, weekKeyOf, withPrintMark } from '../lib/prep';

// Phiếu làm hàng: chọn tuần bán, xem tổng phần mỗi món phải làm trong cả tuần và in ra máy ở quán.
// Mỗi lần in thành công, app lưu MỐC tổng đã in của tuần đó (trên cài đặt quán, mọi máy đều thấy);
// đơn vào sau mốc làm tổng tăng thì hiện mục "Danh sách thêm" = phần tăng thêm để bếp làm bổ sung.
export default function PrepPage({ orders, now, settings, onUpdateSettings }) {
  const weeks = useMemo(() => prepWeeks(orders, now), [orders, now]);
  // D-d: Chủ nhật hiện cả đợt vừa xong lẫn đợt tới (helper dùng chung)
  const sellingRuns = useMemo(() => prepSellingRuns(now), [now]);
  const [chosen, setChosen] = useState(null);
  const key = weeks.some((w) => w.key === chosen) ? chosen : weeks[0]?.key;
  const sheet = useMemo(() => (key ? prepSheet(orders, key, now) : null), [orders, key, now]);
  const label = weeks.find((w) => w.key === key)?.label ?? '';
  const mark = settings?.prepPrintMarks?.[key] ?? null;
  const extras = sheet ? prepDelta(sheet.items, mark?.items) : [];
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const print = async () => {
    setBusy(true);
    try {
      await sendPrepSheet({ ...sheet, extras }, `Tuần bán ${label}`, settings.shopName);
      onUpdateSettings?.({
        prepPrintMarks: withPrintMark(settings?.prepPrintMarks, key, sheet.items, new Date().toISOString(), weekKeyOf(now)),
      });
      setMsg('Đã gửi phiếu ra máy in ở quán');
    } catch {
      setMsg('Chưa gửi được lệnh in, kiểm tra mạng rồi thử lại');
    }
    setBusy(false);
    setTimeout(() => setMsg(null), 4000);
  };

  if (!weeks.length) {
    return (
      <p className="staff-stagger mx-auto max-w-2xl rounded-3xl bg-card px-5 py-12 text-center text-slate-400">
        Không có đơn nào chờ làm. Đơn mới sẽ tự hiện ở đây theo tuần bán.
      </p>
    );
  }

  return (
    <div className="staff-stagger mx-auto max-w-2xl space-y-5 pb-24">
      {sellingRuns.length > 1 && (
        <p className="rounded-2xl bg-slate-100 px-4 py-2 text-sm font-semibold text-slate-700">
          Hôm nay là Chủ nhật: {sellingRuns.map((r) => r.label).join(' · ')} — chọn tab tuần để xem từng đợt.
        </p>
      )}
      <div data-no-swipe className="flex gap-2 overflow-x-auto">
        {weeks.map((w) => (
          <button
            key={w.key}
            onClick={() => setChosen(w.key)}
            aria-pressed={w.key === key}
            className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold ${
              w.key === key ? 'bg-slate-900 text-slate-50' : 'bg-card text-slate-600'
            }`}
          >
            {w.label} <span className={w.key === key ? 'text-slate-300' : 'text-slate-400'}>{w.pending}</span>
          </button>
        ))}
      </div>

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm" aria-label="Món cần làm">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Cần làm · Tuần bán {label}</h2>
            <p className="text-sm text-slate-500">
              {sheet.pendingCount} đơn chờ · {sheet.pickup} đến lấy · {sheet.delivery} giao · {sheet.portions} phần
            </p>
            {sheet.unconfirmedCount > 0 && (
              <p className="text-sm font-semibold text-amber-700">+{sheet.unconfirmedCount} chờ xác nhận</p>
            )}
          </div>
          <button
            onClick={print}
            disabled={busy}
            className="flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white active:bg-blue-600 disabled:opacity-50"
          >
            <Printer size={16} /> In phiếu
          </button>
        </div>
        {sheet.items.length === 0 ? (
          <p className="px-5 py-8 text-center text-slate-400">Đơn tuần này đã làm xong hết</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sheet.items.map((it) => (
              <li key={it.name} className="px-5 py-3">
                <p className="flex items-baseline gap-3">
                  <span className="w-14 shrink-0 text-right text-3xl font-extrabold tabular-nums text-blue-500">{it.qty}</span>
                  <span className="text-xl font-bold text-slate-900">{it.name}</span>
                </p>
                {it.notes.map((n) => (
                  <p key={n.note} className="ml-[4.25rem] text-sm italic text-slate-500">
                    {n.qty} phần: {n.note}
                  </p>
                ))}
              </li>
            ))}
          </ul>
        )}
        {msg && <p className="border-t border-slate-200 px-5 py-3 text-sm font-semibold text-slate-700">{msg}</p>}
      </section>

      {extras.length > 0 && (
        <section className="overflow-hidden rounded-3xl border border-amber-300 bg-card shadow-sm" aria-label="Danh sách thêm">
          <div className="border-b border-amber-200 px-5 py-4">
            <h2 className="text-lg font-bold text-amber-600">Danh sách thêm</h2>
            <p className="text-sm text-slate-500">
              Tăng thêm so với phiếu đã in
              {mark?.printedAt
                ? ` lúc ${new Date(mark.printedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ${new Date(mark.printedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`
                : ''}{' '}
              — chỉ cần làm thêm phần này. In lại phiếu để cập nhật mốc in.
            </p>
          </div>
          <ul className="divide-y divide-slate-100">
            {extras.map((e) => (
              <li key={e.name} className="px-5 py-3">
                <p className="flex items-baseline gap-3">
                  <span className="w-14 shrink-0 text-right text-3xl font-extrabold tabular-nums text-amber-500">+{e.add}</span>
                  <span className="text-xl font-bold text-slate-900">{e.name}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
