import { useMemo } from 'react';
import { formatMoney, weeklyCollection } from '../lib/stats';

// Màu theo cách trả — cùng màu các lát vòng tròn Chốt ca (HomePage SHIFT_COLORS)
const METHOD_COLORS = { cash: '#059669', transfer: '#3b82f6', payid: '#8b5cf6', unknown: '#94a3b8' };

// Tiền đã thu 4 tuần gần nhất, chia Tiền mặt / PayID / Chuyển khoản — tính theo
// paidAt như Chốt ca (cộng các ngày chốt ca trong tuần ra đúng số tuần đó).
const WEEKS_SHOWN = 4;
const WEEK_METHODS = [
  ['cash', 'Tiền mặt'],
  ['payid', 'PayID'],
  ['transfer', 'Chuyển khoản'],
  ['unknown', 'Chưa ghi cách trả'],
];
const shortDate = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;

export default function WeeklyCollectionCard({ orders, now }) {
  const data = useMemo(() => weeklyCollection(orders, WEEKS_SHOWN, now ?? new Date()), [orders, now]);
  // "Chưa ghi cách trả" chỉ hiện khi có tiền, để thẻ gọn
  const methods = WEEK_METHODS.filter(([m]) => m !== 'unknown' || data.sum.unknown > 0);
  const lastDay = (w) => new Date(w.end.getTime() - 86400000);

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm">
      <h2 className="px-5 pt-4 font-bold text-slate-900">Tiền đã thu {WEEKS_SHOWN} tuần gần nhất</h2>
      <div className="px-5 pb-5 pt-2" data-weekly-collection>
        {/* Cộng cả 4 tuần theo từng cách trả */}
        <div className="grid grid-cols-2 gap-2 min-[500px]:grid-cols-4">
          {methods.map(([m, label]) => (
            <div key={m} className="rounded-2xl bg-slate-50 px-3 py-2" data-sum-method={m}>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <i className="h-2 w-2 shrink-0 rounded-full" style={{ background: METHOD_COLORS[m] }} />
                {label}
              </p>
              <p className="font-bold tabular-nums text-slate-900">{formatMoney(data.sum[m])}</p>
            </div>
          ))}
          {/* Nền cam + chữ trắng: đúng ở cả hai giao diện (bg-slate-900 bị giao diện tối đảo thành gần trắng → chữ trắng mất, Paul 20/12) */}
          <div className="rounded-2xl bg-orange-500 px-3 py-2 text-white" data-sum-method="total">
            <p className="text-xs text-white opacity-90">Tổng {WEEKS_SHOWN} tuần</p>
            <p className="font-bold tabular-nums">{formatMoney(data.sum.total)}</p>
          </div>
        </div>

        <ul className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
          {data.weeks.map((w, i) => (
            <li key={w.start.toISOString()} className="py-3" data-week-row={i}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-slate-700">
                  {i === 0 ? 'Tuần này' : i === 1 ? 'Tuần trước' : `${i} tuần trước`}
                  <span className="ml-1.5 font-normal text-slate-400">
                    {shortDate(w.start)} – {shortDate(lastDay(w))}
                  </span>
                </span>
                <span className="shrink-0 font-bold tabular-nums text-slate-900">{formatMoney(w.total)}</span>
              </div>
              {w.total > 0 && (
                <div className="mt-1.5 flex h-1.5 overflow-hidden rounded-full bg-slate-200">
                  {methods.map(([m]) =>
                    w[m] > 0 ? (
                      <div key={m} style={{ width: `${(w[m] / w.total) * 100}%`, background: METHOD_COLORS[m] }} />
                    ) : null,
                  )}
                </div>
              )}
              <p className="mt-1 flex flex-wrap gap-x-3 text-xs tabular-nums text-slate-500">
                {methods.map(([m, label]) => (
                  <span key={m}>
                    {label}: {formatMoney(w[m])}
                  </span>
                ))}
                <span>{w.count} đơn</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
