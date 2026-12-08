// Test sắp xếp trang Thực đơn website.
// Paul, 30/11/2026: món còn hàng lên trước, hết hàng xuống cuối (availableFirst).
// Paul, 08/12/2026: bỏ chia nhóm — một danh sách duy nhất (menuDisplayOrder):
// còn hàng trước, trong mỗi nhóm còn/hết xếp theo lượng bán chạy nhất,
// Bánh Ướt đứng ngay sau Bánh cuốn. Trang chủ và thanh toán không đổi hành vi.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { availableFirst, dishList, menuDisplayOrder, MENU_DISPLAY_ORDER } from '../../src/site/lib.js';
import { DISHES } from '../../src/site/data/dishes.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const names = (rows) => rows.map((r) => r.name ?? r.n);
const slugs = (rows) => rows.map((r) => r.slug);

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

// --- menuDisplayOrder: một danh sách, còn hàng trước, theo hạng bán chạy ---
const fx = [
  { slug: 'cha-chien', available: true },
  { slug: 'banh-cuon', available: true },
  { slug: 'gio-lua', available: true },
  { slug: 'banh-uot', available: true },
  { slug: 'cha-bo', available: false },
  { slug: 'tau-hu-singapore', available: false },
  { slug: 'mon-moi', available: true },
];
check(
  'menuDisplayOrder: còn hàng theo hạng bán chạy, Bánh Ướt ngay sau Bánh cuốn, món mới sau món đã xếp hạng, hết hàng theo hạng',
  slugs(menuDisplayOrder(fx)).join(',') === 'banh-cuon,banh-uot,gio-lua,cha-chien,mon-moi,tau-hu-singapore,cha-bo',
);
check('menuDisplayOrder không sửa mảng gốc', slugs(fx).join(',') === 'cha-chien,banh-cuon,gio-lua,banh-uot,cha-bo,tau-hu-singapore,mon-moi');
check('menuDisplayOrder: danh sách rỗng → rỗng', menuDisplayOrder([]).length === 0);
check(
  'MENU_DISPLAY_ORDER: Bánh Ướt ngay sau Bánh cuốn',
  MENU_DISPLAY_ORDER.indexOf('banh-uot') === MENU_DISPLAY_ORDER.indexOf('banh-cuon') + 1,
);

// --- Bánh Ướt có nội dung website riêng, khớp id thực đơn trong app ---
const buotEntry = DISHES.find((d) => d.slug === 'banh-uot');
check(
  'dishes.js có Bánh Ướt khớp id thực đơn app, thuộc nhóm rolls như Bánh cuốn',
  buotEntry?.id === '56bb3a34-33e7-430f-9c81-5382488a6aa1' && buotEntry?.category === 'rolls',
);

// --- Khoá nguồn: chỉ trang Thực đơn dùng menuDisplayOrder, không còn chia nhóm ---
const menuSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Menu.jsx'), 'utf8');
check('Menu.jsx dùng menuDisplayOrder cho một danh sách duy nhất', menuSrc.includes('menuDisplayOrder(dishes)'));
check('Menu.jsx không còn chia nhóm', !menuSrc.includes('CATEGORIES') && !menuSrc.includes('groups.map'));
const homeSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Home.jsx'), 'utf8');
check('Trang chủ không bị đổi hành vi', !homeSrc.includes('availableFirst') && !homeSrc.includes('menuDisplayOrder'));
const checkoutSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Checkout.jsx'), 'utf8');
check('Thanh toán không bị đổi hành vi', !checkoutSrc.includes('availableFirst') && !checkoutSrc.includes('menuDisplayOrder'));

console.log(`\nmenu-sort: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
