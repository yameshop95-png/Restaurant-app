# Test phiếu làm hàng gom theo tuần

Kiểm chứng `src/lib/prep.js` sau khi đổi phiếu từ gom theo NGÀY sang gom theo TUẦN bán hàng
(Thứ 2–Chủ nhật chứa ngày bán Thứ 7, cùng định nghĩa với Báo cáo):

- Ranh giới tuần (weekKeyOf/weekLabel), gồm Chủ nhật vẫn thuộc tuần bán của Thứ 7 trước đó.
- Tình huống thật 30/11/2026: 3 đơn đến lấy ngày Thứ 2 + 6 đơn Thứ 7 → một phiếu tổng duy nhất (9 đơn chờ).
- Chỉ đơn `pending` cộng vào tổng làm; đơn `done`/`cancelled` không cộng; đơn pending tuần trước gộp vào tuần này.
- Đơn chưa có giờ giao xếp tuần theo ngày tạo; đơn tuần sau tách thành tab tuần riêng.
- Khoá nguồn: PrepPage và bản in không còn mục "Đơn theo giờ".

Chạy: `npm run test:prepweek`
