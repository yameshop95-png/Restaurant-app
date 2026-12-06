// Test đổi loại đơn trong Sửa đơn + làm nổi chữ "Giao hàng" ở danh sách Chờ xử lý
// (Paul, 2/12/2026):
// 1. Form Sửa đơn có nút đổi Giao hàng ↔ Đến lấy khi đơn chưa đi giao
//    (trạng thái pending / done); đơn đang giao / đã giao / đã huỷ thì không có.
// 2. Tạo đơn mới không có nút đổi (loại đơn theo tab như cũ).
// 3. Mọi danh sách đơn: chữ "Giao hàng" màu cam + đậm ở cả OrderRow (kèm icon
//    xe tải — Paul bổ sung 3/12 khi xem danh sách Chờ nấu trên PC/iPad) lẫn
//    OrderCard; không còn cờ bật/tắt theo danh sách.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import NewOrderSheet from '../../src/components/NewOrderSheet.jsx';
import { applyOrderEdit } from '../../src/lib/orderEdit.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const clean = (html) => html.replace(/<!-- -->/g, '').replace(/&amp;/g, '&');

const menu = [
  { id: 'm1', name: 'Bánh cuốn', price: 16, available: true },
  { id: 'm2', name: 'Giò Lụa', price: 13, available: true },
];
const makeOrder = (type, status) => ({
  id: 'o1',
  number: 91,
  type,
  status,
  customer: { name: 'Chị Lan', phone: '0432846789', address: '12 Smith St, Wodonga VIC 3690' },
  deliverAt: '2026-12-04T20:00:00.000Z',
  items: [{ name: 'Bánh cuốn', price: 16, qty: 1 }],
  shippingFee: type === 'delivery' ? 5 : 0,
  discount: 0,
  table: '',
  note: '',
  paid: false,
  createdAt: '2026-12-02T00:00:00.000Z',
});
const renderSheet = (props) =>
  clean(renderToString(React.createElement(NewOrderSheet, { menu, customers: [], orders: [], onSubmit: () => {}, onClose: () => {}, ...props })));

// --- Nút đổi loại đơn trong Sửa đơn ---
const pendingDelivery = renderSheet({ type: 'delivery', order: makeOrder('delivery', 'pending') });
check('Sửa đơn giao đang chờ: có nhóm nút "Loại đơn"', pendingDelivery.includes('aria-label="Loại đơn"'));
check('Sửa đơn giao đang chờ: nút Giao hàng đang được chọn', (pendingDelivery.match(/aria-pressed="true"/g) ?? []).length === 1 && (pendingDelivery.match(/aria-pressed="false"/g) ?? []).length === 1);
check('Sửa đơn giao đang chờ: tiêu đề Sửa đơn #91', pendingDelivery.includes('Sửa đơn #91'));
check('Sửa đơn đến lấy đang chờ: có nút đổi loại', renderSheet({ type: 'pickup', order: makeOrder('pickup', 'pending') }).includes('aria-label="Loại đơn"'));
check('Sửa đơn giao đã nấu xong (done): có nút đổi loại', renderSheet({ type: 'delivery', order: makeOrder('delivery', 'done') }).includes('aria-label="Loại đơn"'));
check('Sửa đơn đang giao (delivering): KHÔNG có nút đổi loại', !renderSheet({ type: 'delivery', order: makeOrder('delivery', 'delivering') }).includes('aria-label="Loại đơn"'));
check('Sửa đơn đã giao (shipped): KHÔNG có nút đổi loại', !renderSheet({ type: 'delivery', order: makeOrder('delivery', 'shipped') }).includes('aria-label="Loại đơn"'));
check('Sửa đơn đã huỷ: KHÔNG có nút đổi loại', !renderSheet({ type: 'pickup', order: makeOrder('pickup', 'cancelled') }).includes('aria-label="Loại đơn"'));
// A4+B4 (audit 06/12, PR 2 của #113) ĐẢO quyết định cũ: tạo đơn mới CŨNG chọn
// loại ngay trong form — mở form từ Chờ nấu không còn bị khoá thành "đến lấy".
check('Tạo đơn mới: CÓ khối chọn loại đơn (A4 — thay cho khoá cũ)', renderSheet({ type: 'delivery' }).includes('aria-label="Loại đơn"'));
check('Tạo đơn mới mở từ tab đến lấy: nút Đến lấy đang được chọn', (() => { const h = renderSheet({ type: 'pickup' }); return (h.match(/aria-pressed="true"/g) ?? []).length === 1; })());

// --- Khoá nguồn: cách ghi loại đơn khi lưu ---
const sheetSrc = readFileSync(path.join(process.cwd(), 'src/components/NewOrderSheet.jsx'), 'utf8');
check('Lưu đơn ghi type theo activeType (loại đã chọn trong form)', sheetSrc.includes('type: activeType'));
check('Điều kiện cho đổi loại: pending hoặc done', sheetSrc.includes("order.status === 'pending' || order.status === 'done'"));
check('Sửa đơn giữ địa chỉ khi đổi sang đến lấy', sheetSrc.includes('address: order ? form.address.trim() :'));

// --- Lưu thật qua tầng dữ liệu: applyOrderEdit phải GHI loại đơn xuống ---
// Lỗi đơn #93 (Paul, 4/12/2026): form gửi type mới nhưng hàm lưu updateOrder
// ở useOrders bỏ sót trường type — bấm Lưu xong đơn vẫn giữ loại cũ.
const editOf = (type) => ({
  type,
  customer: { name: 'Bùi Tuấn(SS)', phone: '', address: '' },
  deliverAt: '2026-12-04T21:30:00.000Z',
  table: '',
  note: '',
  items: [
    { name: 'Bánh cuốn', price: 16, qty: 1 },
    { name: 'Chả Chiên', price: 13, qty: 1 },
  ],
  shippingFee: 0,
  discount: 0,
});
const order93 = {
  id: 'o93',
  number: 93,
  type: 'delivery',
  status: 'pending',
  paid: false,
  paidAt: null,
  createdAt: '2026-12-01T09:53:59.277Z',
  geo: { for: '15 Lindsay st\nWodonga VIC 3690', lat: -36.128487, lng: 146.8782347, zone: 'Wodonga 3690' },
  customer: { name: 'Bùi Tuấn(SS)', phone: '', address: '' },
  deliverAt: '2026-12-04T21:30:00.000Z',
  items: [{ name: 'Bánh cuốn', price: 16, qty: 1 }],
  shippingFee: 0,
  discount: 0,
  table: '',
  note: '',
};
const switched = applyOrderEdit(order93, editOf('pickup'));
check('Đổi giao → đến lấy: type lưu thành pickup', switched.type === 'pickup');
check('Đổi loại: giữ số đơn + trạng thái + thanh toán', switched.number === 93 && switched.status === 'pending' && switched.paid === false);
check('Đổi loại: giữ geo + ngày tạo', switched.geo?.zone === 'Wodonga 3690' && switched.createdAt === order93.createdAt);
check('Đổi loại: món mới từ form được ghi', switched.items.length === 2 && switched.items[1].name === 'Chả Chiên');
check('Đổi ngược đến lấy → giao hàng cũng lưu', applyOrderEdit({ ...order93, type: 'pickup' }, editOf('delivery')).type === 'delivery');
const noType = editOf('pickup');
delete noType.type;
check('Dữ liệu sửa thiếu type → giữ loại cũ', applyOrderEdit(order93, noType).type === 'delivery');

const ordersHookSrc = readFileSync(path.join(process.cwd(), 'src/hooks/useOrders.js'), 'utf8');
check('useOrders lưu sửa đơn qua applyOrderEdit', ordersHookSrc.includes('applyOrderEdit(o, data)'));
check('useOrders không còn tự liệt kê trường (đường cũ bỏ sót type)', !ordersHookSrc.includes('{ ...o, customer, deliverAt, table, note: note.trim(), items, shippingFee, discount }'));

// --- Khoá nguồn: làm nổi "Giao hàng" ở Chờ xử lý ---
const pageSrc = readFileSync(path.join(process.cwd(), 'src/pages/OrdersPage.jsx'), 'utf8');
check('Không còn cờ highlightType — làm nổi áp dụng mọi danh sách', !pageSrc.includes('highlightType'));
check('OrderRow + OrderCard đều có lớp chữ cam đậm cho Giao hàng', (pageSrc.match(/font-bold text-orange-600/g) ?? []).length >= 2);
check('Dòng gọn có icon xe tải cạnh chữ Giao hàng', pageSrc.includes('<Truck size={14}'));
// F1 (audit PR #115): dòng giờ thành điều kiện — đơn giờ thật vẫn "Giao hàng {giờ}",
// đơn timeTbd hiện ngày + "chưa hẹn giờ" (xem test:pr2)
check('Thẻ đơn hiện đủ chữ "Giao hàng" kèm giờ (đơn giờ thật)', pageSrc.includes('Giao hàng ${formatTime(order.deliverAt, true)}'));

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
process.exit(fail ? 1 : 0);
