// Thẻ "Tiền đã thu 4 tuần gần nhất" (Paul 08/12, ở Báo cáo › Theo kỳ): weeklyCollection gom tiền đã
// thu theo tuần (thứ Hai → Chủ nhật) theo paidAt, chia Tiền mặt / PayID /
// Chuyển khoản. Cộng các ngày Chốt ca trong tuần phải ra đúng số tuần.
process.env.TZ = 'Australia/Melbourne';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { dailyCollection, weeklyCollection } from '../../src/lib/stats.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const at = (m, d, h = 9, min = 0) => new Date(2026, m - 1, d, h, min).toISOString();
let seq = 0;
const mk = ({ total, paidAt, method, status = 'shipped', day = at(11, 1) }) => ({
  id: `o${++seq}`, number: seq, type: 'delivery', status,
  items: [{ name: 'Phở', price: total, qty: 1 }], shippingFee: 0, discount: 0,
  deliverAt: day, createdAt: day,
  paid: !!paidAt, paidAt: paidAt ?? null, paymentMethod: paidAt ? method : null,
});

const NOW = new Date(2026, 11, 8, 11, 0); // thứ Ba 08/12
const orders = [
  mk({ total: 100, paidAt: at(12, 7, 0, 5), method: 'cash' }),      // tuần này (T2 00:05)
  mk({ total: 40, paidAt: at(12, 8, 10), method: 'payid' }),        // tuần này
  mk({ total: 25, paidAt: at(12, 8, 10), method: 'transfer' }),     // tuần này
  mk({ total: 70, paidAt: at(12, 6, 23, 50), method: 'cash' }),     // tuần trước (CN 23:50)
  mk({ total: 30, paidAt: at(12, 5, 12), method: 'payid' }),        // tuần trước
  mk({ total: 55, paidAt: at(11, 25, 12), method: 'transfer' }),    // 2 tuần trước
  mk({ total: 10, paidAt: at(11, 17, 12), method: null }),          // 3 tuần trước, chưa ghi cách trả
  mk({ total: 999, paidAt: at(11, 15, 12), method: 'cash' }),       // 4 tuần trước → ngoài khung
  mk({ total: 500, paidAt: at(12, 8, 9), method: 'cash', status: 'cancelled' }), // huỷ → bỏ
  mk({ total: 80 }),                                                // chưa trả → bỏ
];
const r = weeklyCollection(orders, 4, NOW);
const [w0, w1, w2, w3] = r.weeks;
check('4 tuần, mới nhất đầu', r.weeks.length === 4 && w0.start.getDate() === 7 && w3.start.getDate() === 16);
check('tuần này: TM 100, PayID 40, CK 25, tổng 165, 3 đơn', w0.cash === 100 && w0.payid === 40 && w0.transfer === 25 && w0.total === 165 && w0.count === 3);
check('CN 23:50 thuộc tuần trước', w1.cash === 70 && w1.payid === 30 && w1.total === 100);
check('2 tuần trước: CK 55', w2.transfer === 55 && w2.total === 55);
check('3 tuần trước: chưa ghi cách trả 10', w3.unknown === 10 && w3.total === 10);
check('ngoài 4 tuần, đơn huỷ, đơn chưa trả đều bị bỏ', r.sum.total === 330 && r.sum.count === 7);
check('cộng 4 tuần theo cách trả', r.sum.cash === 170 && r.sum.payid === 70 && r.sum.transfer === 80 && r.sum.unknown === 10);

// Cộng Chốt ca từng ngày của tuần này = số tuần này
{
  let sum = 0;
  for (let d = 7; d <= 13; d += 1) sum += dailyCollection(orders, new Date(2026, 11, d, 23, 59)).total;
  check('khớp tổng các ngày Chốt ca trong tuần', sum === w0.total);
}

// Khoá chuỗi trên giao diện
const card = readFileSync(path.resolve('src/components/WeeklyCollectionCard.jsx'), 'utf8');
const report = readFileSync(path.resolve('src/pages/ReportPage.jsx'), 'utf8');
const home = readFileSync(path.resolve('src/pages/HomePage.jsx'), 'utf8');
check('thẻ "Tiền đã thu … tuần gần nhất" nằm ở Báo cáo', card.includes('Tiền đã thu {WEEKS_SHOWN} tuần gần nhất') && report.includes('<WeeklyCollectionCard orders={orders} />'));
check('Màn hình chính chỉ hiện thẻ cho quản lý (không phải chủ quán)', home.includes('{isManager && !isOwner && <WeeklyCollectionCard orders={orders} now={now} />}'));
check('thẻ có nhãn Tiền mặt / PayID / Chuyển khoản', ["['cash', 'Tiền mặt']", "['payid', 'PayID']", "['transfer', 'Chuyển khoản']"].every((t) => card.includes(t)));

console.log(`\n${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
