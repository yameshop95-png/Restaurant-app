# Test: đổi loại đơn trong Sửa đơn + làm nổi "Giao hàng" ở Chờ xử lý

Chạy: `npm run test:typeswitch`

Kiểm (theo yêu cầu của Paul, 2/12/2026):

- Form Sửa đơn hiện nhóm nút **Loại đơn** (Giao hàng / Đến lấy) khi đơn ở trạng thái
  `pending` hoặc `done`; đơn `delivering` / `shipped` / `cancelled` và form Tạo đơn
  thì không hiện.
- Khi lưu, `type` ghi theo loại đang chọn trong form (`activeType`); sửa đơn giữ lại
  địa chỉ kể cả khi đổi sang đến lấy (đổi ngược lại không mất địa chỉ), phí ship tính
  theo loại mới (đến lấy = 0, giao hàng = phí vùng/tay như form tạo đơn).
- **Tầng lưu (bổ sung 4/12/2026, lỗi đơn #93):** `applyOrderEdit` (lib/orderEdit)
  phải ghi `type` xuống đơn đã lưu — trước đây `updateOrder` ở useOrders liệt kê
  thiếu trường này nên đổi loại xong bấm Lưu, đơn vẫn giữ loại cũ. Suite kiểm
  hàm này trực tiếp (đổi cả hai chiều, giữ số đơn/trạng thái/geo) + khoá nguồn
  useOrders dùng đúng hàm đó.
- Mọi danh sách đơn: chữ "Giao hàng" màu cam, đậm ở `OrderRow` (kèm icon xe tải)
  và `OrderCard`. Ban đầu (PR #104) chỉ áp dụng ở Chờ xử lý; Paul xem danh sách
  Chờ nấu trên PC/iPad ngày 3/12 và yêu cầu áp dụng mọi danh sách + thêm icon xe.
