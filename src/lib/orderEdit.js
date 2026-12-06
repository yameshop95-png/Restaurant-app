// Áp một lần Sửa đơn lên đơn đã có. Form sửa gửi xuống các trường dưới đây —
// KỂ CẢ loại đơn (đổi Giao hàng ↔ Đến lấy, PR #104): trước đây hàm lưu ở
// useOrders quên ghi `type` nên đổi loại trên form xong, bấm Lưu, đơn vẫn giữ
// loại cũ (chỉ phí ship/địa chỉ là đổi theo nên nhìn như đã lưu) — Paul bắt
// được ở đơn #93 ngày 4/12/2026. Giữ nguyên: số đơn, trạng thái, thanh toán,
// các mốc thời gian và mọi trường form không đụng tới. Thiếu `type` trong dữ
// liệu gửi xuống thì giữ loại cũ.
export function applyOrderEdit(o, { type, customer, deliverAt, table, note, items, shippingFee, discount, timeTbd }) {
  return {
    ...o,
    ...(type ? { type } : {}),
    // A4 (audit 06/12): cờ "chưa hẹn giờ" — form luôn gửi kèm (true/false) nên
    // ghi thẳng; thiếu hẳn trong dữ liệu gửi xuống thì giữ cờ cũ. Thiếu dòng này
    // là cờ bị nuốt y như lỗi `type` của PR #111.
    ...(timeTbd !== undefined ? { timeTbd: !!timeTbd } : {}),
    customer,
    deliverAt,
    table,
    note: note.trim(),
    items,
    shippingFee,
    discount,
  };
}
