// Test PR 2 của issue #113 (audit 06/12) — Tạo đơn và Chờ nấu:
// A4 kiểm trùng theo TUẦN bán (duplicates), timeTbd qua được tầng lưu
// (applyOrderEdit + addOrder), A8 nhãn đợt kèm ngày + tách tuần sau
// (batches), B5 nhóm "Chờ khách lấy", B6 nút tìm kiếm điện thoại,
// B4 tự in bill đơn tay. Kiểm hàm thật + khoá nguồn các điểm nối.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import OrdersPage from '../../src/pages/OrdersPage.jsx';
import { batchDayLabel, splitCookingWeeks } from '../../src/lib/batches.js';
import { dueInfo, upcomingOrders } from '../../src/lib/due.js';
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
check('B4: tự in bill gồm cả đơn tay đang chờ xử lý', appSrc.includes("o.source !== 'web' &&") && appSrc.includes("o.status === 'pending' &&"));

// --- F1–F4 (Claude audit PR #115, vòng 1) ---
{
  const sat0710 = new Date(2026, 11, 5, 7, 10); // thứ Bảy 5/12, 07:10 — sau giờ giữ chỗ 07:00
  const tbd = { status: 'pending', type: 'delivery', timeTbd: true, deliverAt: new Date(2026, 11, 5, 7, 0).toISOString() };
  const real = { status: 'pending', type: 'delivery', deliverAt: new Date(2026, 11, 5, 7, 0).toISOString() };
  check('F1: dueInfo đơn timeTbd sau giờ giữ chỗ → null (không báo trễ giả)', dueInfo(tbd, sat0710) === null);
  check('F1: dueInfo đơn giờ thật vẫn báo trễ như cũ', dueInfo(real, sat0710)?.level === 'overdue');
  check('F1: upcomingOrders loại đơn timeTbd, giữ đơn giờ thật', (() => { const u = upcomingOrders([tbd, real], sat0710, 60); return u.length === 1 && u[0] === real; })());
  const routeSrc = read('src/components/RoutePlanner.jsx');
  check('F1: lộ trình xếp đơn timeTbd vào nhóm chưa có giờ', routeSrc.includes('o.deliverAt && !o.timeTbd') && routeSrc.includes('!o.deliverAt || o.timeTbd'));
  check('F1: thẻ đơn hiện ngày + "chưa hẹn giờ", không hiện giờ giữ chỗ', ordersSrc.includes('formatDayOnly(order.deliverAt)'));
  check('F1: chip Chưa hẹn giờ sống cả khi đang nấu / chờ mang đi', ordersSrc.includes("order.timeTbd && order.status !== 'shipped'"));
}
check('F2: "Xem thêm" chỉ đếm phần bị limit cắt ở nhóm chính', ordersSrc.includes('weekSplit.current.length - restShown.length') && ordersSrc.includes('doneRestList.length - doneShown.length'));
check('F3: counts có pickupReady (đến lấy + done)', appSrc.includes("pickupReady: orders.filter((o) => o.type !== 'delivery' && o.status === 'done')"));
check('F3: chip Hoàn thành hiện số chờ lấy', ordersSrc.includes('pickupReadyCount') && ordersSrc.includes('chờ lấy'));
check('G1: OrdersPage không còn đọc biến counts không tồn tại', !ordersSrc.includes('counts?.pickupReady') && !ordersSrc.includes('{counts.pickupReady}'));
check('F3: dòng phụ ô Tổng quan thêm số chờ lấy (badge nav giữ = inboxAll theo D-a)', read('src/pages/HomePage.jsx').includes('pending.pickupReady'));
check('F4: in đơn tay chặn đơn sổ giấy + luôn đòi < 1 ngày', appSrc.includes('!isLegacyOrder(o)'));

// --- G1 (Claude audit vòng 2): render thật trang Đơn hàng — bắt lỗi sập trang
// dạng ReferenceError mà khoá nguồn không thấy (bản F3 đầu đọc counts.pickupReady
// trong khi OrdersPage không nhận prop counts) ---
{
  const noop = () => {};
  const smokeOrders = [
    { id: 'p1', number: 201, type: 'pickup', status: 'done', paid: false, customer: { name: 'Khách Lấy', phone: '0400000001', address: '' }, items: [{ name: 'Bánh cuốn', price: 16, qty: 1 }], shippingFee: 0, discount: 0, createdAt: '2026-12-05T00:00:00.000Z', deliverAt: '2026-12-05T01:00:00.000Z' },
    { id: 'p2', number: 202, type: 'pickup', status: 'pending', paid: false, customer: { name: 'Khách Chờ', phone: '', address: '' }, items: [{ name: 'Giò Lụa', price: 13, qty: 1 }], shippingFee: 0, discount: 0, createdAt: '2026-12-05T00:30:00.000Z', deliverAt: null },
  ];
  let smokeHtml = '';
  let renderError = '';
  try {
    smokeHtml = renderToString(
      React.createElement(OrdersPage, {
        orders: smokeOrders, customers: [], menu: [], settings: {}, now: new Date(2026, 11, 5, 9, 0),
        onAddOrder: noop, onUpdateOrder: noop, onSetStatus: noop, onSetPaid: noop, onMarkStep: noop, onPatchOrder: noop,
      }),
    ).replace(/<!-- -->/g, '');
  } catch (e) {
    renderError = e.message;
  }
  check(`G1: trang Đơn hàng render không sập${renderError ? ` (lỗi: ${renderError})` : ''}`, smokeHtml.includes('Hoàn thành'));
  check('G1/F3: chip Hoàn thành hiện "1 chờ lấy" khi có đơn đến lấy đã nấu xong', smokeHtml.includes('1 chờ lấy'));
}

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
