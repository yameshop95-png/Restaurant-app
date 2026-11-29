// Test bỏ bắt buộc SĐT + giờ giao ở form Tạo đơn — Paul, 29/11/2026:
// khách chưa cho SĐT hoặc chưa chốt giờ vẫn tạo đơn được (deliverAt null),
// bổ sung sau bằng Sửa đơn. SĐT có nhập thì vẫn phải đủ 8 chữ số; tên, địa
// chỉ (đơn giao) và món vẫn bắt buộc. Kiểm cả validate (hàm thật) lẫn dấu *
// trên bản render của form.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import NewOrderSheet, { validate } from '../../src/components/NewOrderSheet.jsx';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

const baseForm = { name: 'Chị Lan', phone: '', address: '12 Smith St Wodonga', date: '', time: '', table: '', note: '', shippingFee: '', discount: '' };
const items = [{ name: 'Bánh cuốn', price: 16, qty: 1 }];

// --- validate ---
check('Đơn giao: trống SĐT + trống ngày/giờ → không lỗi', Object.keys(validate(baseForm, items, true, 16)).length === 0);
check('Đơn giao: có ngày, trống giờ → không lỗi', Object.keys(validate({ ...baseForm, date: '2026-12-05' }, items, true, 16)).length === 0);
check('Đơn giao: SĐT đủ 8+ số → không lỗi', Object.keys(validate({ ...baseForm, phone: '0432 846 789' }, items, true, 16)).length === 0);
check('Đơn giao: SĐT nhập dở (3 số) → vẫn báo lỗi', Boolean(validate({ ...baseForm, phone: '123' }, items, true, 16).phone));
check('Đơn đến lấy: trống SĐT + trống ngày/giờ → không lỗi', Object.keys(validate({ ...baseForm, address: '' }, items, false, 16)).length === 0);
check('Vẫn bắt buộc tên khách', Boolean(validate({ ...baseForm, name: ' ' }, items, true, 16).name));
check('Đơn giao vẫn bắt buộc địa chỉ', Boolean(validate({ ...baseForm, address: '' }, items, true, 16).address));
check('Vẫn bắt buộc chọn món', Boolean(validate(baseForm, [], true, 0).items));

// --- Render: dấu * chỉ còn ở Tên, Địa chỉ, Chọn món ---
const menu = [{ id: 'm1', name: 'Bánh cuốn', price: 16, available: true }];
const html = renderToString(React.createElement(NewOrderSheet, { type: 'delivery', menu, customers: [], orders: [], onSubmit: () => {}, onClose: () => {} }))
  .replace(/<!-- -->/g, '')
  .replace(/&amp;/g, '&');
const seg = (from, to) => {
  const a = html.indexOf(from);
  const b = to ? html.indexOf(to, a + from.length) : html.length;
  return a >= 0 && b > a ? html.slice(a, b) : '';
};
check('Nhãn SĐT không còn dấu *', seg('Số điện thoại', 'Địa chỉ').length > 0 && !seg('Số điện thoại', 'Địa chỉ').includes('*'));
check('Nhãn Ngày giao không còn dấu *', seg('Ngày giao', 'Giờ giao').length > 0 && !seg('Ngày giao', 'Giờ giao').includes('*'));
check('Nhãn Giờ giao không còn dấu *', seg('Giờ giao', 'Chọn món').length > 0 && !seg('Giờ giao', 'Chọn món').includes('*'));
check('Tên khách vẫn còn dấu *', seg('Tên khách hàng', 'Số điện thoại').includes('*'));
check('Địa chỉ vẫn còn dấu *', seg('Địa chỉ', 'Ngày giao').includes('*'));

// --- Khoá nguồn: submit chỉ tạo deliverAt khi có cả ngày và giờ ---
const src = readFileSync(path.join(process.cwd(), 'src/components/NewOrderSheet.jsx'), 'utf8');
check('deliverAt = null khi thiếu ngày/giờ', src.includes('form.date && form.time') && src.includes(': null'));

console.log(`\norder-form: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
