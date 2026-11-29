# Test bỏ bắt buộc SĐT + giờ giao ở form Tạo đơn

Chạy: `npm run test:orderform`

Ngữ cảnh (Paul, 29/11/2026): ở form Tạo đơn, SĐT và giờ giao bỏ dấu *
bắt buộc — khách chưa cho SĐT hoặc chưa chốt giờ vẫn tạo đơn được, đơn
lưu với `deliverAt: null` và bổ sung sau bằng Sửa đơn. App đã có sẵn các
chỗ xử lý đơn thiếu giờ (chip "Thiếu giờ giao", loại khỏi lộ trình/chờ
nấu tự động, in bill bỏ dòng giờ, báo cáo lấy ngày tạo thay thế). SĐT có
nhập thì vẫn phải đủ 8 chữ số (gõ dở vẫn báo lỗi); tên khách, địa chỉ
(đơn giao) và món vẫn bắt buộc. Suite kiểm validate (hàm thật export từ
NewOrderSheet) + dấu * trên bản render SSR của form + khoá nguồn cách
tạo deliverAt.
