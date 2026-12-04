// Đơn nhập từ sổ giấy (mùa trước) — mã đơn bắt đầu bằng "so-" (vd so-2026-05-16-645).
// Đây là dữ liệu lịch sử đã giao xong, được nhập hàng loạt vào hệ thống để app có
// đủ số liệu báo cáo của mùa trước (tháng 11/2025 – 5/2026, 680 đơn).
// Đơn sổ giấy chỉ để XEM: gắn nhãn "Sổ giấy" trong danh sách và khoá form sửa
// đơn, tránh nhầm với đơn đang bán và tránh sửa nhầm số liệu lịch sử. Khi thật
// sự cần sửa một đơn sổ giấy, việc sửa làm thẳng trên dữ liệu theo lệnh của chủ
// quán (có ghi lại), không qua form sửa đơn.
export function isLegacyOrder(order) {
  return typeof order?.id === 'string' && order.id.startsWith('so-');
}

// Tìm kiếm ở hai trạm đang làm việc (Chờ xử lý / Chờ nấu) KHÔNG hiện đơn sổ
// giấy (Paul, 4/12/2026): ở hai mục này mà tra ra đơn cũ thì rất dễ nhầm với
// đơn đang bán. Đơn sổ giấy chỉ tra được ở các mục đã xong (Hoàn thành, Đã
// ship, Đã thanh toán, Đã huỷ) — nơi chúng thuộc về; danh sách thường (không
// tìm kiếm) không đổi ở mọi mục.
export function hiddenFromSearch(order, filterId) {
  return (filterId === 'pending' || filterId === 'cooking') && isLegacyOrder(order);
}
