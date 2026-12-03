// Test website tự xếp món còn hàng lên trên — Paul, 30/11/2026 (trang Thực
// đơn) + 3/12/2026 (trang thanh toán + món liên quan ở trang món): món còn
// hàng (available) nổi lên trước, món hết hàng xuống cuối, thứ tự tương đối
// bên trong giữ nguyên như thực đơn app. Trang chủ giữ nguyên hành vi cũ
// (danh sách món nổi bật chọn tay theo featured).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { availableFirst, dishList } from '../../src/site/lib.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const names = (rows) => rows.map((r) => r.name ?? r.n);

// --- availableFirst: logic thuần ---
const fixture = [
  { n: 'A', available: false },
  { n: 'B', available: true },
  { n: 'C', available: false },
  { n: 'D', available: true },
];
check('Món còn hàng lên trước, hết hàng xuống cuối', names(availableFirst(fixture)).join(',') === 'B,D,A,C');
check('Không sửa mảng gốc', names(fixture).join(',') === 'A,B,C,D');
check('Toàn bộ còn hàng → giữ nguyên thứ tự', names(availableFirst(fixture.map((x) => ({ ...x, available: true })))).join(',') === 'A,B,C,D');
check('Toàn bộ hết hàng → giữ nguyên thứ tự', names(availableFirst(fixture.map((x) => ({ ...x, available: false })))).join(',') === 'A,B,C,D');
check('Danh sách rỗng → rỗng', availableFirst([]).length === 0);

// --- Tích hợp với dishList: cờ available từ thực đơn app đi thẳng tới sắp xếp ---
const base = dishList(null).slice(0, 6);
const flags = [false, true, false, true, true, false];
const menu = base.map((r, i) => ({ id: `m${i}`, name: r.name, price: 10, portion: '', available: flags[i] }));
const rows = dishList(menu);
check('dishList giữ đúng cờ available theo món', rows.length === base.length && rows.every((r) => r.available === flags[base.findIndex((b) => b.name === r.name)]));
const sorted = availableFirst(rows);
const expected = [...rows.filter((r) => r.available), ...rows.filter((r) => !r.available)];
check('Sau xếp: mọi món còn hàng đứng trước mọi món hết hàng, thứ tự trong nhóm nguyên vẹn', names(sorted).join('|') === names(expected).join('|'));

// --- Khoá nguồn: Thực đơn + Thanh toán + món liên quan dùng availableFirst ---
const menuSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Menu.jsx'), 'utf8');
check('Menu.jsx xếp cả hai loại nhóm (danh mục + Món khác)', (menuSrc.match(/availableFirst\(dishes\.filter/g) ?? []).length === 2);
const homeSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Home.jsx'), 'utf8');
check('Trang chủ không bị đổi hành vi', !homeSrc.includes('availableFirst'));
const checkoutSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Checkout.jsx'), 'utf8');
check('Checkout.jsx xếp danh sách chọn món còn hàng lên đầu', checkoutSrc.includes('availableFirst(menu).map'));
const dishSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Dish.jsx'), 'utf8');
check('Dish.jsx xếp món liên quan còn hàng lên đầu trước khi lấy 3 món', dishSrc.includes('availableFirst(dishes.filter'));

console.log(`\nmenu-sort: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
