// Test PR 3 của issue #113 (audit 06/12) — Thu tiền đúng chỗ:
// A9+B3 nút "Đã thu" riêng ở lộ trình + nhóm Chờ khách lấy, chip "Chưa thu",
// Công nợ tính từ ngày giao (quá 7 ngày tô đỏ); D-c hàm "chưa thu" dùng chung
// unpaidOrders/unpaidSummary (lib/stats); D-e phiếu làm hàng gộp dishKey +
// chỉ tính đơn đã xác nhận. Kiểm hàm thật + render thật (SSR) OrdersPage với
// bộ lọc Chưa thu và RoutePlanner, cộng khoá nguồn các điểm nối còn lại.
process.env.TZ = 'Australia/Melbourne';

import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import OrdersPage from '../../src/pages/OrdersPage.jsx';
import RoutePlanner from '../../src/components/RoutePlanner.jsx';
import { debtReport } from '../../src/lib/opsReport.js';
import { isConfirmedForPrep, prepSheet } from '../../src/lib/prep.js';
import { dailyCollection, isUnpaidOrder, summarize, unpaidOrders, unpaidSummary } from '../../src/lib/stats.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const at = (m, d, h = 9, min = 0) => new Date(2026, m - 1, d, h, min).toISOString();
// "Bây giờ": thứ Bảy 05/12/2026 12:00 — tuần bán 30/11–06/12
const NOW = new Date(2026, 11, 5, 12, 0);
let seq = 0;
const mk = (extra = {}) => ({
  id: `o${++seq}`,
  number: 100 + seq,
  status: 'shipped',
  type: 'delivery',
  paid: false,
  shippingFee: 0,
  discount: 0,
  customer: { name: 'Khách', phone: '', address: '' },
  items: [{ name: 'Giò Lụa', qty: 1, price: 10 }],
  createdAt: at(12, 3),
  deliverAt: at(12, 5),
  ...extra,
});

// --- D-c: unpaidOrders theo kỳ ---
const todayUnpaid = mk({ id: 'u-today', deliverAt: at(12, 5, 8) });
const yesterdayUnpaid = mk({ id: 'u-yday', deliverAt: at(12, 4, 8) });
const lastWeekUnpaid = mk({ id: 'u-old', deliverAt: at(11, 28, 8), createdAt: at(11, 26) });
const paidToday = mk({ id: 'u-paid', paid: true, deliverAt: at(12, 5, 8) });
const cancelledUnpaid = mk({ id: 'u-cancel', status: 'cancelled', deliverAt: at(12, 5, 8) });
const shippedTodayUnpaid = mk({ id: 'u-trip', deliverAt: at(12, 5, 8), shippedAt: at(12, 5, 10) });
const shippedYesterday = mk({ id: 'u-trip-old', deliverAt: at(12, 4, 8), shippedAt: at(12, 4, 10) });
const all = [todayUnpaid, yesterdayUnpaid, lastWeekUnpaid, paidToday, cancelledUnpaid, shippedTodayUnpaid, shippedYesterday];
const ids = (list) => list.map((o) => o.id).sort().join(',');
check('D-c: isUnpaidOrder — chưa trả + chưa huỷ; đã trả/huỷ đều loại', isUnpaidOrder(todayUnpaid) && !isUnpaidOrder(paidToday) && !isUnpaidOrder(cancelledUnpaid));
check("D-c: kỳ 'today' theo deliverAt hôm nay", ids(unpaidOrders(all, 'today', NOW)) === 'u-today,u-trip');
check("D-c: kỳ 'trip' theo shippedAt hôm nay (đã giao xong hôm nay)", ids(unpaidOrders(all, 'trip', NOW)) === 'u-trip');
check("D-c: kỳ 'week' theo ngày bán trong tuần 30/11–06/12", ids(unpaidOrders(all, 'week', NOW)) === 'u-today,u-trip,u-trip-old,u-yday');
check("D-c: kỳ 'older' trước tuần này", ids(unpaidOrders(all, 'older', NOW)) === 'u-old');
check("D-c: kỳ 'all' gồm mọi đơn chưa thu chưa huỷ", ids(unpaidOrders(all, 'all', NOW)) === 'u-old,u-today,u-trip,u-trip-old,u-yday');
check('D-c: unpaidSummary cộng tiền qua orderTotal (món + ship − giảm)', (() => {
  const s = unpaidSummary([mk({ items: [{ name: 'X', qty: 2, price: 10 }], shippingFee: 5, discount: 3 })], 'all', NOW);
  return s.count === 1 && s.total === 22;
})());

// Các bề mặt cũ phải cho CÙNG số với hàm dùng chung
{
  const dc = dailyCollection(all, NOW);
  check('D-c: Chốt ca (dailyCollection) chưa thu hôm nay = kỳ today của hàm chung', dc.unpaid.count === unpaidSummary(all, 'today', NOW).count && dc.unpaid.total === unpaidSummary(all, 'today', NOW).total);
  const sum = summarize(all, NOW, []);
  check('D-c: Màn hình chính weekUnpaid/olderUnpaid = kỳ week/older của hàm chung',
    sum.weekUnpaid.count === unpaidSummary(all, 'week', NOW).count && sum.olderUnpaid.count === unpaidSummary(all, 'older', NOW).count);
  const routeSrc = read('src/components/RoutePlanner.jsx');
  check("D-c: RoutePlanner tính chưa thu chuyến qua unpaidSummary kỳ 'trip'", routeSrc.includes("unpaidSummary(") && routeSrc.includes("'trip'"));
  const opsSrc = read('src/lib/opsReport.js');
  check("D-c/H1: Công nợ qua unpaidOrders kỳ 'due' (chỉ đơn đã tới ngày giao + đã giao/xong)", opsSrc.includes("unpaidOrders(orders, 'due'"));
}

// --- A9: Công nợ từ ngày giao, quá 7 ngày gắn cờ đỏ ---
{
  const debt = debtReport([
    mk({ id: 'd-new', customer: { name: 'Nợ Mới', phone: '0400111000', address: '' }, deliverAt: at(12, 3), createdAt: at(12, 1) }),
    mk({ id: 'd-old', customer: { name: 'Nợ Cũ', phone: '0400222000', address: '' }, deliverAt: at(11, 25), createdAt: at(11, 20) }),
    // Tạo rất lâu nhưng giao mới hôm qua: tuổi nợ theo ngày GIAO = 1
    mk({ id: 'd-deliv', customer: { name: 'Nợ Giao', phone: '0400333000', address: '' }, deliverAt: at(12, 4), createdAt: at(10, 1) }),
  ], NOW);
  check('A9: Công nợ gồm cả đơn mới giao (3 nhóm, không chờ 7 ngày)', debt.groups.length === 3);
  check('A9: đơn giao 25/11 → 10 ngày, overdue = true', debt.groups.find((g) => g.name === 'Nợ Cũ')?.ageDays === 10 && debt.groups.find((g) => g.name === 'Nợ Cũ')?.overdue === true);
  check('A9: tuổi tính từ ngày giao — tạo 01/10 nhưng giao 04/12 → 1 ngày, chưa quá hạn', debt.groups.find((g) => g.name === 'Nợ Giao')?.ageDays === 1 && debt.groups.find((g) => g.name === 'Nợ Giao')?.overdue === false);
  const opsCardsSrc = read('src/components/OpsCards.jsx');
  check('A9: thẻ Công nợ tô đỏ nhóm quá hạn + nhãn "Quá 7 ngày"', opsCardsSrc.includes('g.overdue') && opsCardsSrc.includes('Quá 7 ngày') && opsCardsSrc.includes('tính từ ngày giao'));
}

// --- H1 (audit vòng 1 PR 3): Công nợ KHÔNG tính đơn chưa tới ngày giao ---
{
  // "Bây giờ" của khối này: thứ Bảy 12/12/2026 12:00
  const NOWH = new Date(2026, 11, 12, 12, 0);
  const futurePending = mk({ id: 'h-future', status: 'pending', customer: { name: 'Khách Tương Lai', phone: '0400444000', address: '' }, deliverAt: at(12, 19, 8), createdAt: at(12, 10) });
  const futureShipped = mk({ id: 'h-future-ship', status: 'shipped', customer: { name: 'Khách Tương Lai', phone: '0400444000', address: '' }, deliverAt: at(12, 19, 8), createdAt: at(12, 10) });
  const todayShipped = mk({ id: 'h-today', status: 'shipped', customer: { name: 'Khách Hôm Nay', phone: '0400555000', address: '' }, deliverAt: at(12, 12, 8), createdAt: at(12, 10), shippedAt: at(12, 12, 10) });
  const oldShipped = mk({ id: 'h-old', status: 'shipped', customer: { name: 'Khách Tám Ngày', phone: '0400666000', address: '' }, deliverAt: at(12, 4, 8), createdAt: at(12, 1), shippedAt: at(12, 4, 10) });
  const overdueDelivering = mk({ id: 'h-delivering', status: 'delivering', customer: { name: 'Khách Đang Giao Quá Ngày', phone: '0400777000', address: '' }, deliverAt: at(12, 11, 8), createdAt: at(12, 9) });
  const todayDelivering = mk({ id: 'h-delivering-today', status: 'delivering', customer: { name: 'Khách Đang Giao Hôm Nay', phone: '0400888000', address: '' }, deliverAt: at(12, 12, 9), createdAt: at(12, 10) });
  const pendingDueToday = mk({ id: 'h-pending-today', status: 'pending', customer: { name: 'Khách Chờ Xử Lý', phone: '0400999000', address: '' }, deliverAt: at(12, 12, 8), createdAt: at(12, 10) });
  const dueIds = ids(unpaidOrders([futurePending, futureShipped, todayShipped, oldShipped, overdueDelivering, todayDelivering, pendingDueToday], 'due', NOWH));
  check("H1: kỳ 'due' — đơn tương lai (pending VÀ shipped hẹn tuần sau) + pending hôm nay + delivering hôm nay đều KHÔNG vào", dueIds === 'h-delivering,h-old,h-today');
  const debt = debtReport([futurePending, todayShipped, oldShipped], NOWH);
  check('H1: đơn tương lai pending 19/12 không vào Công nợ (không còn "đơn cũ nhất -8 ngày")', debt.groups.length === 2 && !debt.groups.some((g) => g.name === 'Khách Tương Lai') && debt.groups.every((g) => g.ageDays >= 0));
  check('H1: đơn đã giao hôm nay chưa thu vào Công nợ với ageDays = 0, không quá hạn', debt.groups.find((g) => g.name === 'Khách Hôm Nay')?.ageDays === 0 && debt.groups.find((g) => g.name === 'Khách Hôm Nay')?.overdue === false);
  check('H1: đơn giao 8 ngày trước → ageDays = 8, overdue = true (tô đỏ)', debt.groups.find((g) => g.name === 'Khách Tám Ngày')?.ageDays === 8 && debt.groups.find((g) => g.name === 'Khách Tám Ngày')?.overdue === true);
}

// --- D-e: prep gộp dishKey + chỉ đơn đã xác nhận ---
{
  const NOWP = new Date(2026, 10, 30, 20, 50);
  const base = { status: 'pending', type: 'pickup', customer: { name: 'K', phone: '', address: '' }, createdAt: at(11, 30, 8), deliverAt: at(12, 5, 8) };
  const orders = [
    { ...base, id: 'p1', items: [{ name: 'Giò Lụa 500g', qty: 2 }] },
    { ...base, id: 'p2', items: [{ name: 'Giò Lụa', qty: 3 }] },
    { ...base, id: 'p3', source: 'web', items: [{ name: 'Bánh cuốn', qty: 9 }] },
    { ...base, id: 'p4', source: 'web', confirmedAt: at(11, 30, 9), items: [{ name: 'Bánh cuốn', qty: 1 }] },
  ];
  const sheet = prepSheet(orders, '2026-11-30', NOWP);
  check('D-e: gộp theo dishKey — "Giò Lụa 500g" + "Giò Lụa" = 1 dòng 5 phần', sheet.items.filter((i) => i.key === 'gio lua').length === 1 && sheet.items.find((i) => i.key === 'gio lua')?.qty === 5);
  check('D-e: đơn web chưa xác nhận KHÔNG vào tổng món (Bánh cuốn chỉ 1, không phải 10)', sheet.items.find((i) => i.key === 'banh cuon')?.qty === 1);
  check('D-e: unconfirmedCount = 1 và pendingCount = 3 đơn đã xác nhận', sheet.unconfirmedCount === 1 && sheet.pendingCount === 3);
  check('D-e: isConfirmedForPrep — tay/web đã xác nhận = true, web chưa xác nhận = false',
    isConfirmedForPrep(orders[0]) && isConfirmedForPrep(orders[3]) && !isConfirmedForPrep(orders[2]));
  check('D-e: PrepPage hiện "+N chờ xác nhận"', read('src/pages/PrepPage.jsx').includes('chờ xác nhận'));
}

// --- A9+B3: khoá nguồn nút "Đã thu" + chip "Chưa thu" ---
{
  const routeSrc = read('src/components/RoutePlanner.jsx');
  const ordersSrc = read('src/pages/OrdersPage.jsx');
  check('A9+B3: RoutePlanner có nút "Đã thu" RIÊNG cạnh "Đã giao xong"', routeSrc.includes('Đã thu') && routeSrc.includes('Đã giao xong'));
  check('A9+B3: RoutePlanner mở bộ chọn cách trả PAYMENT_METHODS và gọi onSetPaid(id, true, method)', routeSrc.includes('PAYMENT_METHODS') && routeSrc.includes('onSetPaid?.(order.id, true, m.id)'));
  check('A9+B3: OrdersPage truyền onSetPaid xuống RoutePlanner', ordersSrc.includes('onSetPaid={onSetPaid}'));
  check('A9: chip "Chưa thu" trong FILTERS của OrdersPage', ordersSrc.includes("id: 'unpaid'") && ordersSrc.includes("label: 'Chưa thu'"));
  check('A9: chip Chưa thu dùng isUnpaidOrder + trạng thái done/shipped', ordersSrc.includes("isUnpaidOrder(o) && (o.status === 'done' || o.status === 'shipped')"));
  check('A9+B3: nhóm Chờ khách lấy dùng thẻ đơn có sẵn nút thanh toán cạnh "Khách đã lấy"', ordersSrc.includes('Chờ khách lấy (${pickupReadyList.length})') && ordersSrc.includes('Khách đã lấy') && ordersSrc.includes('Đã thanh toán'));
}

// --- Render thật: OrdersPage với bộ lọc "Chưa thu" (fixedFilter='unpaid') ---
{
  const noop = () => {};
  const orders = [
    { id: 'r1', number: 301, type: 'pickup', status: 'done', paid: false, customer: { name: 'Khách Chưa Thu', phone: '0400000001', address: '' }, items: [{ name: 'Bánh cuốn', price: 16, qty: 1 }], shippingFee: 0, discount: 0, createdAt: at(12, 5, 7), deliverAt: at(12, 5, 8) },
    { id: 'r2', number: 302, type: 'pickup', status: 'pending', paid: false, customer: { name: 'Khách Đang Chờ', phone: '', address: '' }, items: [{ name: 'Giò Lụa', price: 13, qty: 1 }], shippingFee: 0, discount: 0, createdAt: at(12, 5, 7), deliverAt: at(12, 5, 9) },
    { id: 'r3', number: 303, type: 'pickup', status: 'done', paid: true, paymentMethod: 'cash', customer: { name: 'Khách Đã Thu', phone: '', address: '' }, items: [{ name: 'Giò Lụa', price: 13, qty: 1 }], shippingFee: 0, discount: 0, createdAt: at(12, 5, 7), deliverAt: at(12, 5, 10) },
  ];
  let html = '';
  let renderError = '';
  try {
    html = renderToString(
      React.createElement(OrdersPage, {
        fixedFilter: 'unpaid',
        orders, customers: [], menu: [], settings: {}, now: NOW,
        onAddOrder: noop, onUpdateOrder: noop, onSetStatus: noop, onSetPaid: noop, onMarkStep: noop, onPatchOrder: noop,
      }),
    ).replace(/<!-- -->/g, '');
  } catch (e) {
    renderError = e.message;
  }
  check(`A9: OrdersPage (lọc Chưa thu) render không sập${renderError ? ` (lỗi: ${renderError})` : ''}`, html.length > 0);
  check('A9: lọc Chưa thu hiện đơn done chưa trả', html.includes('Khách Chưa Thu'));
  check('A9: lọc Chưa thu KHÔNG hiện đơn pending (chưa tới bước thu) và đơn đã trả', !html.includes('Khách Đang Chờ') && !html.includes('Khách Đã Thu'));
  check('A9+B3: thẻ đơn trong lọc Chưa thu có nút thanh toán riêng', html.includes('Đã thanh toán'));
}

// --- Render thật: RoutePlanner — điểm dừng có "Đã thu", đơn đã giao hôm nay chưa thu cũng có ---
{
  const noop = () => {};
  const orders = [
    { id: 't1', number: 401, type: 'delivery', status: 'delivering', paid: false, customer: { name: 'Khách Điểm Dừng', phone: '0400000002', address: '1 Main St, Wodonga VIC 3690' }, items: [{ name: 'Bánh cuốn', price: 16, qty: 1 }], shippingFee: 0, discount: 0, createdAt: at(12, 5, 7), deliverAt: at(12, 5, 9) },
    { id: 't2', number: 402, type: 'delivery', status: 'shipped', paid: false, customer: { name: 'Khách Đã Giao', phone: '', address: '2 Main St, Wodonga VIC 3690' }, items: [{ name: 'Giò Lụa', price: 13, qty: 1 }], shippingFee: 0, discount: 0, createdAt: at(12, 5, 7), deliverAt: at(12, 5, 8), shippedAt: at(12, 5, 10) },
  ];
  let html = '';
  let renderError = '';
  try {
    html = renderToString(
      React.createElement(RoutePlanner, {
        orders, now: NOW, settings: {}, onSetStatus: noop, onSetPaid: noop, onStoreGeo: noop,
      }),
    ).replace(/<!-- -->/g, '');
  } catch (e) {
    renderError = e.message;
  }
  check(`A9+B3: RoutePlanner render không sập${renderError ? ` (lỗi: ${renderError})` : ''}`, html.length > 0);
  check('A9+B3: điểm dừng đang giao có nút "Đã giao xong" VÀ nút "Đã thu" riêng', html.includes('Đã giao xong') && html.includes('Đã thu'));
  check('A9+B3: khối "Đã giao hôm nay" liệt kê đơn đã giao chưa thu kèm nút "Đã thu"', html.includes('Đã giao hôm nay') && html.includes('Khách Đã Giao'));
}

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
