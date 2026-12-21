// Test PR 6 (issue #113) — Bố cục và dữ liệu còn lại: C1, C2, C3, C5, C6,
// D-d, D-g, D-j, D-k, E4 + 2 nit mang sang từ PR 4.
// Kiểm hàm thật ở tầng lib (phoneKey, sellingWeek, currentRun, prep,
// summarize, matchZone, duplicates.customerKey) + khoá nguồn cho phần CSS/UI.
process.env.TZ = 'Australia/Melbourne';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { phoneKey } from '../../src/lib/phoneKey.js';
import { customerKey } from '../../src/lib/duplicates.js';
import { primarySaturday, saturdayLabel, sellingSaturdays } from '../../src/lib/sellingWeek.js';
import { currentRun, runSaturdayOf } from '../../src/lib/currentRun.js';
import { prepSellingRuns } from '../../src/lib/prep.js';
import { summarize } from '../../src/lib/stats.js';
import { matchZone } from '../../src/lib/shippingZones.js';
import { mergeInto } from '../../src/hooks/useCustomers.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// --- D-g: phoneKey dùng chung -------------------------------------------
check('phoneKey: "+61 412 345 678" → 0412345678', phoneKey('+61 412 345 678') === '0412345678');
check('phoneKey: "61412345678" → 0412345678', phoneKey('61412345678') === '0412345678');
check('phoneKey: "0061 412 345 678" → 0412345678', phoneKey('0061 412 345 678') === '0412345678');
check('phoneKey: "0412 345 678" giữ nguyên', phoneKey('0412 345 678') === '0412345678');
check('phoneKey: "(04) 1234-5678" lột ký tự lạ', phoneKey('(04) 1234-5678') === '0412345678');
check('phoneKey: rỗng/null → ""', phoneKey('') === '' && phoneKey(null) === '');
check('phoneKey: số bàn +61 2 … → 02…', phoneKey('+61 2 1234 5678') === '0212345678');
check(
  'D-g: duplicates.customerKey gộp +61 với 0',
  customerKey({ customer: { phone: '+61 412 345 678' } }) === customerKey({ customer: { phone: '0412 345 678' } }),
);
check('D-g: useCustomers dùng phoneKey chung', read('src/hooks/useCustomers.js').includes("from '../lib/phoneKey'"));
check('D-g: duplicates dùng phoneKey chung', read('src/lib/duplicates.js').includes("from './phoneKey.js'"));
const phoneSql = read('sql/phone_key.sql');
check('D-g: sql/phone_key.sql có hàm phone_key + mirror 61→0', phoneSql.includes('phone_key') && phoneSql.includes("like '61%'"));
check('D-g: sql/phone_key.sql có truy vấn CHỈ ĐỌC liệt kê khách trùng (comment, không tự gộp)', phoneSql.includes('CHỈ ĐỌC') && phoneSql.includes('having count(*) > 1'));

// --- P1 (Claude soát #119): mergeInto KHÔNG được làm mất bản ghi cũ --------
// Danh bạ có sẵn 2 bản ghi trùng khoá phoneKey mới (0412… và +61 412…) + 1 bản
// khác. Lưu một khách KHÔNG liên quan → số bản ghi không giảm, không bản nào
// rơi khỏi danh sách (write() suy ra removed từ đó — rơi = DELETE lên máy chủ).
const dupA = { id: 'cust-a', name: 'Khách A', phone: '0412 345 678', address: '1 A St', marketingConsent: true, consentAt: '2026-01-01T00:00:00.000Z', note: 'ghi chú A' };
const dupB = { id: 'cust-b', name: 'Khách B', phone: '+61 412 345 678', address: '2 B St' };
const custC = { id: 'cust-c', name: 'Khách C', phone: '0400 111 222', address: '' };
const bookBefore = [dupA, dupB, custC];
const afterUnrelated = mergeInto(bookBefore, [{ name: 'Hoa', phone: '0400 999 888' }]);
check('P1: lưu khách khác — số bản ghi không giảm (3 → 4)', afterUnrelated.length === 4);
check('P1: cả 2 bản trùng khoá cũ vẫn còn nguyên', ['cust-a', 'cust-b', 'cust-c'].every((id) => afterUnrelated.some((c) => c.id === id)));
check('P1: bản A giữ nguyên marketingConsent + ghi chú', afterUnrelated.find((c) => c.id === 'cust-a')?.marketingConsent === true && afterUnrelated.find((c) => c.id === 'cust-a')?.note === 'ghi chú A');
// Khách mới vào trùng khoá: chỉ cập nhật bản ĐẦU TIÊN khớp, bản trùng còn lại giữ nguyên
const afterMatch = mergeInto(bookBefore, [{ name: 'Khách A Mới', phone: '0412345678', address: '9 New St' }]);
check('P1: khách trùng khoá cập nhật đúng bản đầu tiên, không thêm/xoá bản nào', afterMatch.length === 3 && afterMatch[0].id === 'cust-a' && afterMatch[0].name === 'Khách A Mới' && afterMatch[1].id === 'cust-b' && afterMatch[1].name === 'Khách B');
check('P1: mergeInto không còn dựng Map trên toàn bộ danh bạ', !read('src/hooks/useCustomers.js').includes('new Map(list.map'));

// --- D-d: helper tuần bán dùng chung --------------------------------------
const MON = new Date(2026, 10, 30, 9); // Thứ 2 30/11/2026
const SAT = new Date(2026, 11, 5, 9); // Thứ 7 05/12/2026
const SUN = new Date(2026, 11, 6, 9); // Chủ nhật 06/12/2026
check('D-d: Thứ 2 → 1 đợt current, thứ Bảy 05/12', sellingSaturdays(MON).length === 1 && sellingSaturdays(MON)[0].kind === 'current' && ymd(sellingSaturdays(MON)[0].saturday) === '2026-12-05');
check('D-d: Thứ 7 → 1 đợt current cùng thứ Bảy đó', sellingSaturdays(SAT).length === 1 && ymd(sellingSaturdays(SAT)[0].saturday) === '2026-12-05');
const sunRuns = sellingSaturdays(SUN);
check('D-d: Chủ nhật → CẢ HAI đợt (vừa xong 05/12 + tới 12/12)', sunRuns.length === 2 && sunRuns[0].kind === 'just-finished' && ymd(sunRuns[0].saturday) === '2026-12-05' && sunRuns[1].kind === 'next' && ymd(sunRuns[1].saturday) === '2026-12-12');
check('D-d: nhãn Chủ nhật ghi rõ ngày cả hai đợt', sunRuns[0].label.includes('05/12') && sunRuns[1].label.includes('12/12'));
check('D-d: primarySaturday(Chủ nhật) = thứ Bảy tới 12/12', ymd(primarySaturday(SUN)) === '2026-12-12');
check('D-d: runSaturdayOf dùng helper chung (CN → 12/12, T7 → 05/12)', ymd(runSaturdayOf(SUN)) === '2026-12-12' && ymd(runSaturdayOf(SAT)) === '2026-12-05');
check('D-d: currentRun(Chủ nhật) trả runs đủ 2 đợt', currentRun([], SUN).runs.length === 2);
check('D-d: currentRun(Thứ 7) trả runs 1 đợt', currentRun([], SAT).runs.length === 1);
check('D-d: summarize().sellingRuns — CN 2 đợt, T7 1 đợt', summarize([], SUN).sellingRuns.length === 2 && summarize([], SAT).sellingRuns.length === 1);
const prepRuns = prepSellingRuns(SUN);
check('D-d: prepSellingRuns(Chủ nhật) có khoá tuần 2026-11-30 + 2026-12-07', prepRuns.length === 2 && prepRuns[0].weekKey === '2026-11-30' && prepRuns[1].weekKey === '2026-12-07');
check('D-d: saturdayLabel có ngày/tháng', saturdayLabel(SAT) === 'Thứ 7 05/12');

// --- D-j: matchZone bỏ dấu + quy ước doanh thu ----------------------------
check('D-j: matchZone khớp tên khu có dấu ("Wodongà")', matchZone('12 Smith St, Wodongà VIC 3690')?.id === 'wodonga');
check('D-j: matchZone địa chỉ thường vẫn đúng', matchZone('500 Dean St, Albury NSW 2640')?.id === 'albury');
const zoneSql = read('sql/match_zone.sql');
check('D-j: sql/match_zone.sql bỏ dấu bằng translate như JS', zoneSql.includes('translate(') && zoneSql.includes('match_zone'));
check('D-j: quy ước doanh thu tuần đã ghi ở summarize (chưa xác nhận + giao không được VẪN tính)', read('src/lib/stats.js').includes('QUY ƯỚC DOANH THU TUẦN'));

// --- 2 nit của PR 4 --------------------------------------------------------
const ordersSrc = read('src/pages/OrdersPage.jsx');
check('Nit 1: OrdersPage gọi dueInfo kèm webOrdering', ordersSrc.includes('dueInfo(order, now, webOrdering)'));
check('Nit 1: OrderCard nhận webOrdering từ settings ở mọi chỗ render', (ordersSrc.match(/webOrdering=\{settings\?\.webOrdering \?\? null\}/g) ?? []).length >= 2);
const opsSrc = read('src/lib/opsReport.js');
// (12/2026: lời gọi nằm trong runPlan, giờ xuất phát danh nghĩa `depart` thay cho `now`.)
check('Nit 2: opsReport gọi planRouteByArea kèm webOrdering', opsSrc.includes('planRouteByArea(runOrders, geo, start, depart, { homeSide, webOrdering })'));
check('Nit 2: OpsCards truyền webOrdering vào deliveryReport', read('src/components/OpsCards.jsx').includes('webOrdering: settings?.webOrdering ?? null'));

// --- C1/C2/C3/C5/C6: khoá cấu trúc UI --------------------------------------
check('C1: cột phải OrdersPage là khung cuộn riêng, top nằm dưới thanh lọc (P2)', ordersSrc.includes('top-[13.5rem] max-h-[calc(100dvh-14.5rem-7.5rem)] overflow-y-auto') && ordersSrc.includes('data-split-detail'));
check('C1: đầu thẻ + hàng nút dính trong thẻ', ordersSrc.includes('data-card-header') && ordersSrc.includes('data-card-actions'));
check('P2: sticky chỉ bật qua prop stickyChrome và chỉ khung chi tiết mới truyền', ordersSrc.includes('stickyChrome = false') && ordersSrc.includes('stickyChrome\n') && (ordersSrc.match(/data-card-actions/g) ?? []).length >= 3);
check('P2b: sticky của Chờ xử lý nằm trên WRAPPER (không phải hàng nút trong — wrapper cao bằng hàng nút thì sticky không thoát được)', ordersSrc.includes("sticky -bottom-4 z-10 -mx-4 -mb-4 mt-2 space-y-2 bg-card"));
check('P2b: sticky của Giao không được nằm trên WRAPPER', ordersSrc.includes("sticky -bottom-4 z-10 -mx-4 -mb-4 mt-3 space-y-2 bg-card"));
check('P2c: nút nổi Tạo đơn ở lg dời sang cột danh sách (khỏi đè hàng nút dính của thẻ chi tiết)', ordersSrc.includes('lg:left-[20rem] lg:right-auto'));
const sidebarSrc = read('src/components/Sidebar.jsx');
check('C2: Sidebar cuộn cả khối + mục gọn py-2.5 + 2 banner nối thành 1 khối', sidebarSrc.includes('flex-col overflow-y-auto') && sidebarSrc.includes('px-4 py-2.5') && sidebarSrc.includes('rounded-b-xl'));
const routeSrc = read('src/components/RoutePlanner.jsx');
check('C3: link điểm dừng có min-h-11 (≥4 chỗ)', (routeSrc.match(/min-h-11/g) ?? []).length >= 4);
check('C3: nút "Đã giao xong" rộng cả hàng', routeSrc.includes('order-last flex min-h-11 w-full'));
const uiSrc = read('src/site/ui.jsx');
check('C5: MessengerButton nâng lên cả ở checkout (không còn loại trừ checkout)', !uiSrc.includes("route.name !== 'checkout' && dishes.some") && uiSrc.includes('const cartShown = mounted && dishes.some'));
check('C5: ẩn "Đặt món" khi đang ở trang Đặt món', uiSrc.includes("route.name !== 'checkout' && ("));
const homeSrc = read('src/pages/HomePage.jsx');
check('C6: chú thích donut bỏ truncate (cho xuống dòng)', !homeSrc.includes('flex-1 truncate'));
check('D-k: handover đã sửa summarize theo saleDate + RoutePlanner PR #59 + routeMode PR #117', (() => { const h = read('docs/james-handover.md'); return h.includes('saleDate') && h.includes('PR #59 bỏ hẳn') && h.includes("settings.routeMode"); })());
check('E4: report-tabs ghim đồng hồ (PinnedDate)', read('tests/report-tabs/session.mjs').includes('PinnedDate'));

// --- C7: tên mục thống nhất (Paul chốt 07/12 — làm sau loạt, PR riêng) ------
const navSrc = read('src/components/navigation.js');
const bottomSrc = read('src/components/BottomNav.jsx');
check('C7: navigation.js dùng tên thống nhất (Tổng quan / Khách trên web / Món ăn / Quản lý kho)', navSrc.includes("label: 'Tổng quan'") && navSrc.includes("label: 'Khách trên web'") && navSrc.includes("label: 'Món ăn'") && navSrc.includes("label: 'Quản lý kho'"));
check('C7: không còn tên cũ lẫn tiếng Anh trong navigation.js', !navSrc.includes('Màn hình chính') && !navSrc.includes('Customer Active') && !navSrc.includes('Inventory Management') && !navSrc.includes('Quản lý món ăn'));
check('C7: BottomNav khớp navigation.js ở home + menu', bottomSrc.includes("label: 'Tổng quan'") && bottomSrc.includes("label: 'Món ăn'"));


// --- Khách không SĐT vào danh bạ (Paul báo 18/12/2026: C Thảo gõ tên không ra) --
const bookNoPhone = mergeInto([], [{ name: 'C Thảo', phone: '', address: '39 Melrose Dr' }]);
check('Danh bạ: khách không SĐT được thêm (C Thảo)', bookNoPhone.length === 1 && bookNoPhone[0].address === '39 Melrose Dr');
const bookAgain = mergeInto(bookNoPhone, [{ name: 'C Thảo', phone: '', address: '39 Melrose Dr, West Wodonga' }]);
check('Danh bạ: đặt lại trùng tên không SĐT thì gộp một bản + cập nhật địa chỉ', bookAgain.length === 1 && bookAgain[0].address.includes('West Wodonga'));
const bookTwo = mergeInto(bookAgain, [{ name: 'Nguyễn Thảo', phone: '', address: '9 Gordon St' }]);
check('Danh bạ: hai tên khác nhau không SĐT vẫn hai bản riêng', bookTwo.length === 2);
const appSrc = read('src/App.jsx');
check('Danh bạ: createOrder không còn chặn lưu khách theo SĐT', appSrc.includes('const rememberCustomer = (customer) => saveCustomer(customer);'));
check('Danh bạ: editOrder lưu khách không điều kiện SĐT', appSrc.includes('    saveCustomerQuiet(order.customer);') && !appSrc.includes('if (order.customer.phone) saveCustomerQuiet'));

console.log(`\nPR6: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
