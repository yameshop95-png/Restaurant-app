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
