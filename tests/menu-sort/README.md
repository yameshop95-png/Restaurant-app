# Test trang Thực đơn website: món còn hàng tự lên trên

Chạy: `npm run test:menusort`

Ngữ cảnh (Paul, 30/11/2026): trang Thực đơn trên website (wodovn.xyz/order)
tự sắp xếp trong từng nhóm món — món còn hàng lên trước, món hết hàng
xuống cuối nhóm (vẫn hiện mờ kèm nhãn hết hàng), thứ tự tương đối trong
mỗi nhóm giữ nguyên như thứ tự thực đơn trong app. Helper `availableFirst`
ở src/site/lib.js (sort ổn định, không sửa mảng gốc); chỉ Menu.jsx dùng —
trang chủ và thanh toán giữ nguyên hành vi (có khoá nguồn kiểm tra).
