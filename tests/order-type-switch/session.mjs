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
check('Tạo đơn mới: KHÔNG có nút đổi loại', !renderSheet({ type: 'delivery' }).includes('aria-label="Loại đơn"'));

// --- Khoá nguồn: cách ghi loại đơn khi lưu ---
const sheetSrc = readFileSync(path.join(process.cwd(), 'src/components/NewOrderSheet.jsx'), 'utf8');
check('Lưu đơn ghi type theo activeType (loại đã chọn trong form)', sheetSrc.includes('type: activeType'));
check('Điều kiện cho đổi loại: pending hoặc done', sheetSrc.includes("order.status === 'pending' || order.status === 'done'"));
check('Sửa đơn giữ địa chỉ khi đổi sang đến lấy', sheetSrc.includes('address: order ? form.address.trim() :'));

// --- Khoá nguồn: làm nổi "Giao hàng" ở Chờ xử lý ---
const pageSrc = readFileSync(path.join(process.cwd(), 'src/pages/OrdersPage.jsx'), 'utf8');
check('Không còn cờ highlightType — làm nổi áp dụng mọi danh sách', !pageSrc.includes('highlightType'));
check('OrderRow + OrderCard đều có lớp chữ cam đậm cho Giao hàng', (pageSrc.match(/font-bold text-orange-600/g) ?? []).length >= 2);
check('Dòng gọn có icon xe tải cạnh chữ Giao hàng', pageSrc.includes('<Truck size={14}'));
check('Thẻ đơn hiện đủ chữ "Giao hàng" kèm giờ', pageSrc.includes('Giao hàng {formatTime(order.deliverAt, true)}'));

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
process.exit(fail ? 1 : 0);
