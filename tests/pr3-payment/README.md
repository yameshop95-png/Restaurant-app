# Test PR 3 (issue #113) — Thu tiền đúng chỗ

Chạy: `npm run test:pr3`

Kiểm A9+B3 (nút "Đã thu" riêng ở RoutePlanner + nhóm Chờ khách lấy, chip
"Chưa thu", Công nợ từ ngày giao / quá 7 ngày tô đỏ), D-c (hàm chưa thu dùng
chung `unpaidOrders`/`unpaidSummary` ở lib/stats cho Chốt ca, lộ trình, Màn
hình chính, Công nợ) và D-e (prep gộp theo dishKey, chỉ tính đơn đã xác nhận,
đơn chưa xác nhận đếm riêng "+N chờ xác nhận"). Gồm render thật (SSR)
OrdersPage với `fixedFilter='unpaid'` và RoutePlanner.
