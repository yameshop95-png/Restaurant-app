// Test lọc theo TUẦN ở Chờ xử lý / Chờ nấu — Paul, 4/12/2026: hai trạm này
// phải lọc theo tuần bán hàng chứ không theo ngày. Quy tắc ở src/lib/dateFilter.js:
// matchesDateInWeek khớp đơn tạo/giao trong cùng tuần Thứ 2 → Chủ nhật (giờ
// Melbourne, TZ được run.mjs ghim) với ngày được chọn — cùng định nghĩa "đợt"
// với Phiếu làm hàng/Báo cáo. matchesDate (theo ngày) giữ nguyên cho các mục
// đã xong. Tuần kiểm chứng: Thứ 4 2/12/2026 → Thứ 2 30/11 – Chủ nhật 6/12,
// ngày bán Thứ 7 5/12.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { matchesDate, matchesDateInWeek } from '../../src/lib/dateFilter.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// Đơn tạo 00:30 Thứ 2 30/11 (giờ Melbourne) — đầu tuần
const oMon = { createdAt: '2026-11-29T13:30:00.000Z' };
// Đơn tạo tuần trước, giao 09:30 Chủ nhật 6/12 — cuối tuần, tính theo ngày giao
const oSun = { createdAt: '2026-11-20T00:00:00.000Z', deliverAt: '2026-12-05T22:30:00.000Z' };
// Đơn tạo 00:30 Thứ 2 7/12 — tuần sau
const oNextMon = { createdAt: '2026-12-06T13:30:00.000Z' };
// Đơn tạo 23:30 Chủ nhật 29/11 — cuối tuần trước
const oPrevSun = { createdAt: '2026-11-29T12:30:00.000Z' };

// --- matchesDateInWeek: chọn Thứ 4 2/12 ---
check('Đơn đầu tuần (Thứ 2 30/11) khớp tuần', matchesDateInWeek(oMon, '2026-12-02') === true);
check('Đơn giao Chủ nhật 6/12 khớp tuần (theo ngày giao)', matchesDateInWeek(oSun, '2026-12-02') === true);
check('Đơn Thứ 2 tuần sau (7/12) KHÔNG khớp', matchesDateInWeek(oNextMon, '2026-12-02') === false);
check('Đơn Chủ nhật tuần trước (29/11) KHÔNG khớp', matchesDateInWeek(oPrevSun, '2026-12-02') === false);
check('Chọn Thứ 7 5/12 (ngày bán) vẫn ra cùng tuần', matchesDateInWeek(oMon, '2026-12-05') === true);
check('Chọn Chủ nhật 6/12 vẫn ra cùng tuần', matchesDateInWeek(oSun, '2026-12-06') === true);
check('Chọn Thứ 2 7/12 thì đơn tuần trước rơi ra', matchesDateInWeek(oMon, '2026-12-07') === false);
check('Không chọn ngày → luôn khớp', matchesDateInWeek(oNextMon, '') === true);

// --- matchesDate: theo ngày, giữ nguyên cho các mục đã xong ---
// Đơn tạo 09:00 Thứ 4 2/12 (Melbourne)
const oWed = { createdAt: '2026-12-01T22:00:00.000Z' };
// Đơn tạo 30/11 nhưng giao 12:00 Thứ 4 2/12
const oDeliverWed = { createdAt: '2026-11-29T13:30:00.000Z', deliverAt: '2026-12-02T01:00:00.000Z' };
check('Theo ngày: đơn tạo đúng ngày 2/12 khớp', matchesDate(oWed, '2026-12-02') === true);
check('Theo ngày: đơn giao đúng ngày 2/12 khớp', matchesDate(oDeliverWed, '2026-12-02') === true);
check('Theo ngày: đơn 2/12 không khớp ngày 3/12', matchesDate(oWed, '2026-12-03') === false);
check('Theo ngày: đơn đầu tuần không khớp ngày 2/12 (khác lọc tuần)', matchesDate(oMon, '2026-12-02') === false);
check('Theo ngày: không chọn ngày → luôn khớp', matchesDate(oWed, '') === true);

// --- Khoá nguồn ở OrdersPage ---
const pageSrc = readFileSync(path.join(process.cwd(), 'src/pages/OrdersPage.jsx'), 'utf8');
check('OrdersPage dùng lib/dateFilter', pageSrc.includes("from '../lib/dateFilter'"));
check('OrdersPage không còn tự định nghĩa matchesDate', !pageSrc.includes('function matchesDate'));
check('Chọn cách khớp theo mục: pending/cooking → tuần, còn lại → ngày',
  pageSrc.includes("filter === 'pending' || filter === 'cooking' ? matchesDateInWeek : matchesDate"));
check('Nhãn kết quả hiện tuần ở hai trạm (pickedWeekLabel + weekLabel)',
  pageSrc.includes('pickedWeekLabel') && pageSrc.includes('weekLabel(weekKeyOf(') && pageSrc.includes('tuần ${pickedWeekLabel}'));

console.log(`\nweek-filter: ${pass} đạt, ${fail} hỏng`);
if (fail > 0) process.exit(1);
