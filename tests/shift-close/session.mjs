// Issue #121 (Paul 08/12): khách nợ đơn tuần trước, tuần này trả thì tiền đó
// hiện ở Chốt ca như tiền bán tuần mới. dailyCollection nay tách
// current (đơn bán tuần này / trả trước tuần sau) và debt (đơn bán trước tuần này),
// tổng ngày và các trường theo cách trả giữ nguyên (khớp két tiền).
process.env.TZ = 'Australia/Melbourne';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { dailyCollection, summarize } from '../../src/lib/stats.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const at = (m, d, h = 9, min = 0) => new Date(2026, m - 1, d, h, min).toISOString();
let seq = 0;
const mk = ({ total, deliverAt, createdAt = deliverAt, paidAt, method, status = 'shipped' }) => ({
  id: `o${++seq}`,
  number: seq,
  type: 'delivery',
  status,
  items: [{ name: 'Phở', price: total, qty: 1 }],
  shippingFee: 0,
  discount: 0,
  deliverAt,
  createdAt,
  paid: !!paidAt,
  paidAt: paidAt ?? null,
  paymentMethod: paidAt ? method : null,
});

// 1) Thứ Ba 08/12 (giống ảnh Paul): đơn T7 05/12 trả hôm nay tiền mặt $144,
//    đơn tạo hôm nay trả PayID $50.
{
  const NOW = new Date(2026, 11, 8, 11, 17);
  const A = mk({ total: 144, deliverAt: at(12, 5, 10), paidAt: at(12, 8, 10), method: 'cash' });
  const B = mk({ total: 50, deliverAt: null, createdAt: at(12, 8, 9), paidAt: at(12, 8, 9, 30), method: 'payid', status: 'done' });
  B.deliverAt = undefined;
  const dc = dailyCollection([A, B], NOW);
  check('1: tổng ngày = 194 (giữ nguyên, khớp két)', dc.total === 194);
  check('1: debt = $144, 1 đơn, toàn tiền mặt', dc.debt.total === 144 && dc.debt.count === 1 && dc.debt.cash.total === 144 && dc.debt.payid.count === 0);
  check('1: current = $50, 1 đơn, PayID', dc.current.total === 50 && dc.current.count === 1 && dc.current.payid.total === 50 && dc.current.cash.count === 0);
  check('1: trường cũ theo cách trả vẫn là tổng cả 2 khối', dc.cash.total === 144 && dc.payid.total === 50 && dc.cash.count === 1);
  check('1: current + debt = tổng', dc.current.total + dc.debt.total === dc.total && dc.current.count + dc.debt.count === dc.cash.count + dc.transfer.count + dc.payid.count + dc.unknown.count);
  // Tổng tuần này (theo ngày bán) KHÔNG nhận đơn A dù A trả trong tuần này
  const st = summarize([A, B], NOW);
  check('1: Tổng tuần này không tính tiền nợ cũ (đơn A ở tuần trước)', st.weekRevenue === 50 && st.weekPaid.total === 50);
}

// 2) Thứ Bảy, đơn giao T7 trả ngay hôm đó → không phải nợ
{
  const NOW = new Date(2026, 11, 12, 18, 0);
  const o = mk({ total: 80, deliverAt: at(12, 12, 10), paidAt: at(12, 12, 11), method: 'transfer' });
  const dc = dailyCollection([o], NOW);
  check('2: T7 trả ngay → debt.count = 0, current = 80', dc.debt.count === 0 && dc.current.total === 80);
}

// 3) Thứ Hai 07/12 (00:30) trả đơn T7 05/12 → thu nợ (tuần mới từ Thứ Hai 00:00)
{
  const NOW = new Date(2026, 11, 7, 0, 45);
  const o = mk({ total: 60, deliverAt: at(12, 5, 10), paidAt: at(12, 7, 0, 30), method: 'cash' });
  const dc = dailyCollection([o], NOW);
  check('3: T2 trả đơn T7 tuần trước → debt', dc.debt.count === 1 && dc.debt.total === 60 && dc.current.count === 0);
}

// 4) Trả trước cho tuần sau → current
{
  const NOW = new Date(2026, 11, 10, 12, 0);
  const o = mk({ total: 40, deliverAt: at(12, 19, 10), paidAt: at(12, 10, 11), method: 'payid', status: 'pending' });
  const dc = dailyCollection([o], NOW);
  check('4: trả trước cho đơn tuần sau → current', dc.current.count === 1 && dc.debt.count === 0);
}

// 5) Đơn huỷ không tính
{
  const NOW = new Date(2026, 11, 8, 12, 0);
  const o = mk({ total: 99, deliverAt: at(12, 5, 10), paidAt: at(12, 8, 10), method: 'cash', status: 'cancelled' });
  const dc = dailyCollection([o], NOW);
  check('5: đơn huỷ không vào tổng / current / debt', dc.total === 0 && dc.debt.count === 0 && dc.current.count === 0);
}

// 6) Khoá giao diện: thẻ Chốt ca có 2 khối, khối 0 đơn bị ẩn, lát nợ tô nhạt,
//    tin "Gửi chốt ca" chia khối.
{
  const home = readFileSync(path.join(process.cwd(), 'src/pages/HomePage.jsx'), 'utf8');
  check('6: có 2 tiêu đề khối', home.includes("'Tiền bán tuần này'") && home.includes("'Thu nợ tuần trước'"));
  check('6: khối 0 đơn bị ẩn', home.includes('.filter((g) => g.count > 0)'));
  check('6: trong khối chỉ hiện cách trả có tiền', home.includes('day[key][m].count > 0'));
  check('6: lát / chấm màu thu nợ tô nhạt', home.includes('strokeOpacity={e.faded ? DEBT_OPACITY : undefined}') && home.includes('opacity: r.faded ? DEBT_OPACITY : undefined'));
  check('6: tin Gửi chốt ca chia theo khối', home.includes('...groups.flatMap((g) => [') && home.includes('`${g.title}: ${formatMoney(g.total)} (${g.count} đơn)`'));
}

console.log(`\nShiftClose: ${pass} pass, ${fail} fail`);
if (fail) process.exit(1);
