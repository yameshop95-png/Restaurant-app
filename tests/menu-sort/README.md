# Test website: món còn hàng tự lên trên

Chạy: `npm run test:menusort`

Ngữ cảnh (Paul, 30/11/2026 + 3/12/2026): trên website (wodovn.xyz/order),
món còn hàng tự lên trước, món hết hàng xuống cuối (vẫn hiện mờ kèm nhãn
hết hàng), thứ tự tương đối giữ nguyên như thứ tự thực đơn trong app.
Helper `availableFirst` ở src/site/lib.js (sort ổn định, không sửa mảng gốc).

Áp dụng ở: trang Thực đơn (trong từng nhóm món — PR #99), trang Thanh toán
(danh sách chọn món — Paul phát hiện 3/12 là chưa áp, món hết nằm xen giữa),
và mục món liên quan ở trang món. Trang chủ giữ nguyên hành vi (món nổi bật
chọn tay theo featured) — có khoá nguồn kiểm tra cả bốn bề mặt.
