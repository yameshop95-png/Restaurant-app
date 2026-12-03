// Test đơn sổ giấy: gắn nhãn + khoá sửa — Paul, 3/12/2026: 680 đơn lịch sử
// mùa trước được nhập từ sổ giấy (mã "so-…") nằm chung trong app, dễ nhầm với
// đơn đang bán và form sửa đơn vẫn mở ra sửa được. Quy tắc: đơn sổ giấy có nhãn
// "Sổ giấy" trong danh sách và chỉ mở được ở chế độ xem (src/lib/legacyOrder.js
// + nhánh chỉ-xem trong NewOrderSheet). Kiểm hàm thật, bản render của sheet ở
// cả hai chế độ (sổ giấy → chỉ xem; đơn thường → form sửa nguyên vẹn) và khoá
// nguồn ở OrdersPage.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import NewOrderSheet from '../../src/components/NewOrderSheet.jsx';
import { isLegacyOrder } from '../../src/lib/legacyOrder.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// --- isLegacyOrder: chỉ đúng mã nhập sổ giấy "so-…" ---
check('Mã so-2026-05-16-645 → đơn sổ giấy', isLegacyOrder({ id: 'so-2026-05-16-645' }) === true);
check('Mã so- trần → vẫn là sổ giấy', isLegacyOrder({ id: 'so-' }) === true);
check('Đơn app (uuid) → không phải', isLegacyOrder({ id: '8e09475f-4952-4d4d-9aac-142b95bb9923' }) === false);
check('Mã chứa so- ở giữa → không phải', isLegacyOrder({ id: 'xso-2026-05-16' }) === false);
check('Mã SO- viết hoa → không phải', isLegacyOrder({ id: 'SO-2026-05-16' }) === false);
check('Đơn rỗng/thiếu mã → không phải, không văng lỗi',
  isLegacyOrder(null) === false && isLegacyOrder(undefined) === false && isLegacyOrder({}) === false && isLegacyOrder({ id: 123 }) === false);

const menu = [
  { id: 'm1', name: 'Bánh cuốn', price: 16, portion: '1 kg', available: true },
  { id: 'm2', name: 'Bánh Giò', price: 6, portion: '1 cái', available: true },
  { id: 'm3', name: 'Chả Bì', price: 13, portion: '500g', available: true },
];

// Đơn sổ giấy đúng hình dạng thật (đơn tuần 27 của khách Thảo Vũ Thị)
const legacyOrder = {
  id: 'so-2026-05-16-645',
  number: 0,
  type: 'pickup',
  status: 'shipped',
  paid: true,
  note: 'Sổ giấy tuần 27',
  customer: { name: 'Thảo Vũ Thị', phone: '', address: '' },
  items: [
    { name: 'Chả Bì', qty: 1, price: 12.5 },
    { name: 'Bánh Giò', qty: 6, price: 6 },
    { name: 'Bánh Chưng mặn', qty: 2, price: 15 },
  ],
  shippingFee: 0,
  discount: 0,
  deliverAt: '2026-05-15T23:00:00.000Z',
  createdAt: '2026-05-13T02:00:00.000Z',
};

const clean = (html) => html.replace(/<!-- -->/g, '').replace(/&amp;/g, '&');

// --- Sheet mở đơn sổ giấy: chế độ chỉ xem ---
const legacyHtml = clean(renderToString(React.createElement(NewOrderSheet, {
  type: 'pickup', order: legacyOrder, menu, customers: [], orders: [], onSubmit: () => {}, onClose: () => {},
})));
check('Tiêu đề hiện "Đơn #0 · Sổ giấy"', legacyHtml.includes('Đơn #0 · Sổ giấy'));
check('Có banner "chỉ xem, không sửa được"', legacyHtml.includes('chỉ xem, không sửa được'));
check('Hiện tên khách Thảo Vũ Thị', legacyHtml.includes('Thảo Vũ Thị'));
check('Hiện món Bánh Giò + Chả Bì + Bánh Chưng mặn',
  legacyHtml.includes('Bánh Giò') && legacyHtml.includes('Chả Bì') && legacyHtml.includes('Bánh Chưng mặn'));
check('Tổng đơn đúng $78.50 (12.5 + 6×6 + 2×15)', legacyHtml.includes('$78.50'));
check('Hiện ghi chú "Sổ giấy tuần 27"', legacyHtml.includes('Sổ giấy tuần 27'));
check('KHÔNG có nút "Lưu thay đổi" (không nộp được)', !legacyHtml.includes('Lưu thay đổi'));
check('KHÔNG có tiêu đề form "Sửa đơn #"', !legacyHtml.includes('Sửa đơn #'));
check('KHÔNG có ô ghi chú món của form sửa', !legacyHtml.includes('Ghi chú cho'));
check('Có nút Đóng để thoát', legacyHtml.includes('Đóng'));

// --- Sheet mở đơn thường: form sửa nguyên vẹn ---
const normalOrder = {
  ...legacyOrder,
  id: '8e09475f-4952-4d4d-9aac-142b95bb9923',
  number: 98,
  status: 'pending',
  paid: false,
  note: '',
};
const normalHtml = clean(renderToString(React.createElement(NewOrderSheet, {
  type: 'pickup', order: normalOrder, menu, customers: [], orders: [], onSubmit: () => {}, onClose: () => {},
})));
check('Đơn thường: tiêu đề "Sửa đơn #98"', normalHtml.includes('Sửa đơn #98'));
check('Đơn thường: có nút "Lưu thay đổi"', normalHtml.includes('Lưu thay đổi'));
check('Đơn thường: KHÔNG có banner chỉ-xem', !normalHtml.includes('chỉ xem, không sửa được'));

// --- Khoá nguồn ---
const sheetSrc = readFileSync(path.join(process.cwd(), 'src/components/NewOrderSheet.jsx'), 'utf8');
check('Sheet dùng quy tắc chung lib/legacyOrder', sheetSrc.includes("from '../lib/legacyOrder'"));
check('Nhánh chỉ-xem đứng trước tiêu đề form sửa',
  sheetSrc.indexOf('isLegacyOrder(order)') > -1 && sheetSrc.indexOf('isLegacyOrder(order)') < sheetSrc.indexOf('Sửa đơn #'));

const pageSrc = readFileSync(path.join(process.cwd(), 'src/pages/OrdersPage.jsx'), 'utf8');
check('OrdersPage dùng lib/legacyOrder', pageSrc.includes("from '../lib/legacyOrder'"));
check('Nhãn "Sổ giấy" hiện ở cả thẻ đơn và hàng gọn (≥2 chỗ)',
  (pageSrc.match(/Sổ giấy/g) ?? []).length >= 2);
check('Nút mở đơn sổ giấy ghi "Xem đơn" (không phải "Sửa đơn")', pageSrc.includes('Xem đơn'));

console.log(`\nlegacy-order: ${pass} đạt, ${fail} hỏng`);
if (fail > 0) process.exit(1);
