# Test: lọc theo tuần ở Chờ xử lý / Chờ nấu

Paul, 4/12/2026: ô lọc ngày ở mục **Chờ xử lý** và **Chờ nấu** phải lọc theo
**tuần** chứ không theo ngày — bếp làm việc theo tuần bán hàng (đợt Thứ 7).

Quy tắc (src/lib/dateFilter.js):

- `matchesDateInWeek(order, date)`: đơn khớp khi ngày tạo HOẶC ngày giao nằm
  trong cùng tuần **Thứ 2 → Chủ nhật** (giờ máy) với ngày được chọn — cùng
  định nghĩa "đợt" với Phiếu làm hàng và Báo cáo (`weekKeyOf` ở lib/prep).
  Chọn bất kỳ ngày nào trong tuần (kể cả Thứ 7 hay Chủ nhật) đều ra cùng một
  tập đơn.
- `matchesDate(order, date)`: giữ nguyên kiểu khớp đúng 1 ngày, dùng ở các
  mục còn lại (Hoàn thành, Đã ship, …).
- OrdersPage chọn hàm theo mục đang mở; nhãn kết quả ở hai trạm đang làm
  việc hiện "· tuần Thứ 7 DD/MM" thay cho "ngày DD/MM/YYYY".

PR này chồng trên PR #109 (ẩn đơn sổ giấy khỏi tìm kiếm ở hai trạm) — cùng
sửa một dòng lọc trong OrdersPage.

Chạy: `npm run test:weekfilter` (run.mjs ghim TZ=Australia/Melbourne)
