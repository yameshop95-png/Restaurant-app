// Test PR 1 — "Tín hiệu dẫn đúng đơn" (issue #113, audit 06/12):
//   A1+B1: bấm thông báo đơn web = ĐÃ NHẬN đơn, mở Đơn hàng → Chờ xử lý, cuộn tới
//          và tô đúng thẻ đơn; thông báo không tự tắt sau 10 phút; App nhắc lại
//          định kỳ trong giờ mở quán khi hộp thư còn đơn chưa nhận.
//   A2+B2: Chờ xử lý gộp cả 2 loại đơn (như Chờ nấu), tab loại chỉ còn ở các mục
//          đã xong, số trên tab loại = đơn chưa nhận, tìm kiếm ở hộp thư quét mọi loại.
//   A3:    chip "Chưa nhắn khách" sống tới khi nhắn/bỏ qua ở mọi trạng thái (trừ
//          huỷ); nút Nhắn khách hiện cho mọi đơn chưa huỷ; có số "Chưa nhắn (N)".
//   A10+C4: MỘT khung xếp chồng chung — thông báo đơn trên, cảnh báo in dưới.
//   D-a:   ô Tổng quan ở Màn hình chính đếm đúng như badge (inboxAll / deliveryAction).
//   D-b:   ô "cần xong trong 1 giờ" ở Sidebar mở đúng trạm của đơn gấp nhất.
// Kiểm hàm thật needsCustomerMessage + khoá nguồn ở các file đã sửa.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { needsCustomerMessage } from '../../src/lib/orderStatus.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};
const read = (rel) => readFileSync(path.join(process.cwd(), rel), 'utf8');

const T = '2026-12-05T01:00:00.000Z';
const web = (patch = {}) => ({ source: 'web', status: 'pending', confirmedAt: T, ...patch });

// --- A3: needsCustomerMessage — chip sống qua mọi trạng thái cho tới khi nhắn ---
check('Web + đã xác nhận + đang chờ → cần nhắn', needsCustomerMessage(web()) === true);
check('Web + đã xác nhận + ĐÃ NẤU XONG → vẫn cần nhắn (A3)', needsCustomerMessage(web({ status: 'done' })) === true);
check('Web + đã xác nhận + đang giao → vẫn cần nhắn', needsCustomerMessage(web({ status: 'delivering' })) === true);
check('Web + đã xác nhận + đã ship → vẫn cần nhắn', needsCustomerMessage(web({ status: 'shipped' })) === true);
check('Web + đã xác nhận + ĐÃ HUỶ → không nhắn nữa', needsCustomerMessage(web({ status: 'cancelled' })) === false);
check('Đã nhắn (messagedAt) → hết chip', needsCustomerMessage(web({ status: 'done', messagedAt: T })) === false);
check('Đã tick bỏ qua (messageSkippedAt) → hết chip', needsCustomerMessage(web({ messageSkippedAt: T })) === false);
check('Chưa xác nhận → chưa hiện chip', needsCustomerMessage(web({ confirmedAt: null })) === false);
check('Đơn tạo tay (không phải web) → không chip', needsCustomerMessage({ source: 'manual', status: 'done', confirmedAt: T }) === false);
check('Đơn rỗng → không văng lỗi', needsCustomerMessage(null) === false && needsCustomerMessage(undefined) === false);

// --- A1: thông báo không tự tắt, bấm = nhận đơn + mở đúng trạm ---
const alertSrc = read('src/components/OnlineOrderAlert.jsx');
check('A1: OnlineOrderAlert không còn tự tắt sau 10 phút', !alertSrc.includes('10 * 60000') && !alertSrc.includes('setTimeout'));
check('A10: OnlineOrderAlert không tự định vị fixed (nằm trong khung chung ở App)', !alertSrc.includes('fixed inset-x-0'));
check('B1: thẻ thông báo ghi rõ bấm để nhận đơn và mở đúng thẻ đơn', alertSrc.includes('bấm để nhận đơn và mở đúng thẻ đơn'));

const appSrc = read('src/App.jsx');
check('B1: bấm thông báo ghi receivedAt (Đã nhận đơn)', appSrc.includes('markStep(o.id, { receivedAt:'));
check('A1: bấm thông báo mở tab Đơn hàng (không mở Đơn ship theo loại đơn nữa)',
  appSrc.includes('const openOnlineOrder') && !appSrc.includes("o.type === 'delivery' ? 'delivery' : 'orders'"));
check('A1: App truyền focusOrderId cho trang để cuộn tới đúng thẻ đơn', appSrc.includes('focusOrderId={focusOrderId}'));
check('A1: App nhắc lại mỗi 12 phút khi hộp thư còn đơn chưa nhận', appSrc.includes('12 * 60000') && appSrc.includes('REMIND_MS'));
check('A10/C4: khung xếp chồng chung, thông báo đơn TRƯỚC cảnh báo in',
  appSrc.indexOf('<OnlineOrderAlert') > -1 && appSrc.indexOf('<OnlineOrderAlert') < appSrc.indexOf('<PrintStatus'));

const printSrc = read('src/components/PrintStatus.jsx');
check('A10: PrintStatus không còn fixed top-3 tự chồng lên thông báo đơn', !printSrc.includes('fixed inset-x-3 top-3'));

// --- A2/B2 + A3 ở OrdersPage ---
const ordersSrc = read('src/pages/OrdersPage.jsx');
check('A2/B2: pool của Chờ xử lý gộp mọi loại đơn (mergedType)', ordersSrc.includes('mergedType') && ordersSrc.includes("filter === 'pending' || filter === 'cooking'"));
check('A2: số đếm tab Chờ xử lý tính trên mọi đơn, không theo tab loại', ordersSrc.includes("f.id === 'pending' && !fixedType"));
check('B2: tab loại đơn ẩn khi ở Chờ xử lý / Chờ nấu', ordersSrc.includes("filter !== 'pending' && filter !== 'cooking'"));
check('A2: số chờ trên tab loại = đơn chưa nhận (isInboxOrder)', ordersSrc.includes('(o) => isInboxOrder(o) &&'));
check('A1: OrdersPage có data-order-id để cuộn tới đúng thẻ', ordersSrc.includes('data-order-id={order.id}'));
check('A1: OrdersPage nhận focusOrderId và về đúng trạm Chờ xử lý', ordersSrc.includes("setFilterState('pending')"));
check('A3: nút Nhắn khách hiện cho mọi đơn chưa huỷ', ordersSrc.includes('order.customer?.phone && !cancelled'));
check('A3: nhắn tin sau khi nấu xong vẫn ghi messagedAt', ordersSrc.includes("order.status === 'cancelled') return"));
check('A3: có dòng số "Chưa nhắn khách" cho điện thoại', ordersSrc.includes('Chưa nhắn khách: {unmessagedCount} đơn'));

// --- D-a / D-b ---
const homeSrc = read('src/pages/HomePage.jsx');
check('D-a: ô Đơn hàng ở Tổng quan dùng inboxAll như badge', homeSrc.includes('pending.inboxAll ?? pending.pendingAll'));
check('D-a: ô Đơn ship ở Tổng quan dùng deliveryAction như badge', homeSrc.includes('pending.deliveryAction ?? pending.pendingDelivery'));

const sidebarSrc = read('src/components/Sidebar.jsx');
check('D-b: Sidebar mở trạm theo đơn gấp nhất (hộp thư / chờ nấu / đơn ship)',
  sidebarSrc.includes('isInboxOrder(urgent)') && sidebarSrc.includes('isCookingOrder(urgent)'));

console.log(`\nKẾT QUẢ: ${pass} đạt, ${fail} trượt`);
if (fail > 0) process.exit(1);
