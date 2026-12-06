// Test PR 2 của issue #113 (audit 06/12) — Tạo đơn và Chờ nấu:
// A4 kiểm trùng theo TUẦN bán (duplicates), timeTbd qua được tầng lưu
// (applyOrderEdit + addOrder), A8 nhãn đợt kèm ngày + tách tuần sau
// (batches), B5 nhóm "Chờ khách lấy", B6 nút tìm kiếm điện thoại,
// B4 tự in bill đơn tay. Kiểm hàm thật + khoá nguồn các điểm nối.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { batchDayLabel, splitCookingWeeks } from '../../src/lib/batches.js';
import { duplicateNumbers, findDuplicate } from '../../src/lib/duplicates.js';
import { applyOrderEdit } from '../../src/lib/orderEdit.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');

// --- A4: kiểm trùng theo cùng khách + cùng TUẦN BÁN (trước đây theo ngày) ---
// Tuần bán 30/11–6/12/2026: đơn cũ giao thứ Năm 3/12, đơn mới giao thứ Bảy 5/12
const cust = { name: 'Chị Lan', phone: '0432846789' };
const oldOrder = { id: 'a', number: 10, status: 'pending', customer: cust, deliverAt: '2026-12-03T02:00:00.000Z', createdAt: '2026-12-01T00:00:00.000Z', items: [{ name: 'Bánh cuốn', qty: 1 }] };
const draft = { customer: cust, deliverAt: '2026-12-05T02:00:00.000Z', items: [{ name: 'Giò Lụa', qty: 1 }] };
check('A4: khác ngày nhưng CÙNG tuần → vẫn báo trùng', findDuplicate(draft, [oldOrder])?.id === 'a');
check('A4: món khác hẳn vẫn báo trùng ở mức khách (không sameItems)', findDuplicate(draft, [oldOrder]) !== null);
check('A4: sameItems khác món → không tính trùng y hệt', findDuplicate(draft, [oldOrder], { sameItems: true }) === null);
check('A4: sameItems cùng món → trùng y hệt', findDuplicate({ ...draft, items: [{ name: 'Bánh cuốn', qty: 1 }] }, [oldOrder], { sameItems: true })?.id === 'a');
const nextWeekOrder = { ...oldOrder, id: 'b', deliverAt: '2026-12-10T02:00:00.000Z' };
check('A4: đơn tuần SAU → không báo trùng với tuần này', findDuplicate(draft, [nextWeekOrder]) === null);
check('A4: đơn đã huỷ không tính trùng', findDuplicate(draft, [{ ...oldOrder, status: 'cancelled' }]) === null);
{
  const o2 = { ...oldOrder, id: 'c', number: 11, deliverAt: '2026-12-05T02:00:00.000Z' };
  const map = duplicateNumbers([oldOrder, o2, nextWeekOrder]);
  check('A4: duplicateNumbers gộp 2 đơn khác ngày cùng tuần + cùng món', map.get('a')?.includes(11) === true && map.get('c')?.includes(10) === true);
  check('A4: duplicateNumbers không gộp đơn khác tuần', !map.has('b'));
}

// --- A4: timeTbd phải qua được tầng lưu (bài học PR #111: form gửi mà hàm lưu nuốt) ---
{
  const base = { id: 'x', type: 'pickup', status: 'pending', customer: cust, deliverAt: null, table: '', note: '', items: [], shippingFee: 0, discount: 0 };
  const form = { type: 'pickup', customer: cust, deliverAt: '2026-12-05T07:00:00.000Z', table: '', note: '', items: [], shippingFee: 0, discount: 0 };
  check('A4: sửa đơn đặt timeTbd=true → cờ được ghi', applyOrderEdit(base, { ...form, timeTbd: true }).timeTbd === true);
  check('A4: khách chốt giờ thật → timeTbd xoá về false', applyOrderEdit({ ...base, timeTbd: true }, { ...form, timeTbd: false }).timeTbd === false);
  check('A4: dữ liệu sửa không nhắc timeTbd → giữ cờ cũ', applyOrderEdit({ ...base, timeTbd: true }, { ...form }).timeTbd === true);
  const useOrdersSrc = read('src/hooks/useOrders.js');
  check('A4: addOrder cũng nhận và lưu timeTbd', useOrdersSrc.includes('timeTbd })') && useOrdersSrc.includes('...(timeTbd ? { timeTbd: true } : {})'));
}

// --- A8: nhãn đợt kèm ngày + tách tuần này / tuần sau ---
check('A8: nhãn ngày đợt — thứ Bảy 12/12/2026', batchDayLabel('2026-12-12') === 'T7 12/12');
check('A8: nhãn ngày đợt — Chủ nhật 6/12/2026', batchDayLabel('2026-12-06') === 'CN 06/12');
{
  // "Bây giờ" = thứ Bảy 5/12/2026 (tuần bán 30/11–6/12)
  const now = new Date(2026, 11, 5, 9, 0);
  const mk = (id, iso) => ({ id, deliverAt: iso, createdAt: '2026-12-01T00:00:00.000Z' });
  const orders = [
    mk('this-sat', '2026-12-05T01:00:00.000Z'),
    mk('leftover', '2026-11-28T01:00:00.000Z'), // tồn từ tuần trước → ở nhóm chính
    mk('next-sat', '2026-12-12T01:00:00.000Z'),
    mk('next-week-no-date', null), // không ngày giao: theo ngày tạo (tuần này)
  ];
  orders[3].createdAt = '2026-12-04T00:00:00.000Z';
  const { current, next } = splitCookingWeeks(orders, now);
  check('A8: đơn tuần này + đơn tồn tuần trước ở nhóm chính', current.map((o) => o.id).join(',') === 'this-sat,leftover,next-week-no-date');
  check('A8: đơn thứ Bảy tuần sau tách riêng', next.map((o) => o.id).join(',') === 'next-sat');
}

// --- Khoá nguồn: OrdersPage / App ---
const ordersSrc = read('src/pages/OrdersPage.jsx');
check('A4: chip "Chưa hẹn giờ" trên thẻ đơn', ordersSrc.includes('Chưa hẹn giờ') && ordersSrc.includes('order.timeTbd'));
check('A8: nhãn đợt dùng batchDayLabel khi nhiều ngày', ordersSrc.includes('batchDayLabel(b.dayKey)'));
check('A8: nhóm "Tuần sau (N)" gập được trong Chờ nấu', ordersSrc.includes('Tuần sau (${weekSplit.next.length})') && ordersSrc.includes('showNextWeek'));
check('B5: nhóm "Chờ khách lấy (N)" ở mục Hoàn thành', ordersSrc.includes('Chờ khách lấy (${pickupReadyList.length})'));
check('B6: điện thoại có nút mở tìm kiếm, hàng tìm kiếm thu gọn', ordersSrc.includes('setSearchOpen(true)') && ordersSrc.includes("lg:flex"));
const appSrc = read('src/App.jsx');
check('B4: tự in bill gồm cả đơn tay đang chờ xử lý', appSrc.includes("o.source !== 'web' && o.status === 'pending'"));

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
