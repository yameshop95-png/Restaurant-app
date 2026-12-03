// Lọc đơn theo ngày được chọn ở ô lịch của trang Đơn hàng.
// - Mặc định (các mục đã xong): khớp NGÀY — đơn tạo hoặc giao trong đúng ngày đó.
// - Ở Chờ xử lý / Chờ nấu (Paul, 4/12/2026): khớp cả TUẦN bán hàng chứa ngày
//   được chọn — tuần Thứ 2 00:00 → Chủ nhật 24:00 theo giờ máy, cùng định
//   nghĩa "đợt" với Phiếu làm hàng và Báo cáo (weekKeyOf ở lib/prep). Bếp làm
//   việc theo tuần: chọn bất kỳ ngày nào trong tuần cũng ra hết đơn của tuần.
import { weekKeyOf } from './prep.js';

const local = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Lọc theo ngày (YYYY-MM-DD): đơn tạo hoặc giao trong ngày đó, theo giờ máy
export function matchesDate(order, date) {
  if (!date) return true;
  return local(order.createdAt) === date || Boolean(order.deliverAt && local(order.deliverAt) === date);
}

// Lọc theo tuần: đơn tạo hoặc giao trong cùng tuần (Thứ 2 → Chủ nhật) với ngày được chọn
export function matchesDateInWeek(order, date) {
  if (!date) return true;
  const [y, m, d] = date.split('-').map(Number);
  const key = weekKeyOf(new Date(y, m - 1, d));
  return weekKeyOf(new Date(order.createdAt)) === key || Boolean(order.deliverAt && weekKeyOf(new Date(order.deliverAt)) === key);
}
