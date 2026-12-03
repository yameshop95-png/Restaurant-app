# Test: đơn sổ giấy — gắn nhãn + khoá sửa

Paul, 3/12/2026: 680 đơn lịch sử mùa trước (11/2025–5/2026) được nhập từ sổ
giấy vào app với mã `so-…` để mục Báo cáo có đủ số liệu. Chúng nằm chung danh
sách với đơn đang bán nên dễ nhầm, và form "Sửa đơn" vẫn mở ra sửa được —
nguy cơ sửa nhầm số liệu lịch sử.

Quy tắc (src/lib/legacyOrder.js): đơn có `id` bắt đầu bằng `so-` là đơn sổ
giấy. Với các đơn này:

- Danh sách đơn (thẻ đơn + hàng gọn ở khung chia đôi) hiện nhãn **"Sổ giấy"**.
- Nút mở đơn ghi **"Xem đơn"** thay vì "Sửa đơn"; sheet mở ra ở chế độ chỉ
  xem (banner "Đơn nhập từ sổ giấy — chỉ xem, không sửa được", tóm tắt khách,
  món, tổng tiền, ghi chú) — không có đường nào nộp thay đổi.
- Đơn thường (app/web) không đổi gì: form sửa nguyên vẹn.

Chạy: `npm run test:legacy`
