// Tên trạng thái đơn và cách thanh toán, dùng chung cho màn hình, thông báo và file Excel.

export const STATUS_LABEL = {
  pending: 'Chờ xử lý',
  done: 'Hoàn thành',
  delivering: 'Đang giao',
  shipped: 'Đã ship',
  cancelled: 'Đã huỷ',
  failed: 'Giao không được',
};

// Đơn đến lấy: bước cuối là "Đã lấy" thay vì "Đã ship"
export const statusLabel = (status, type) => (type === 'pickup' && status === 'shipped' ? 'Đã lấy' : STATUS_LABEL[status]);

// Hai loại đơn. Đơn "tại quán" của bản cũ được đổi thành "đến lấy" khi mở app.
export const ORDER_TYPES = {
  pickup: { label: 'Đến lấy', timeLabel: 'Giờ đến lấy', dateLabel: 'Ngày lấy', verb: 'Lấy' },
  delivery: { label: 'Giao hàng', timeLabel: 'Giờ giao', dateLabel: 'Ngày giao', verb: 'Giao' },
};
export const orderType = (type) => (type === 'delivery' ? 'delivery' : 'pickup');

// Đơn tính là "đã giao hôm nay" cho tiến độ / đối soát chuyến: trạng thái shipped và
// mốc shippedAt (lúc bấm "Đã giao xong", do setStatus trong useOrders ghi) rơi vào
// hôm nay theo giờ máy. Đơn đã ship từ trước khi app có shippedAt thì không có mốc
// này nên không được tính — đó là lịch sử, cố ý loại ra để số liệu chuyến không bị
// đơn cũ làm sai lệch dần theo thời gian.
export function isShippedToday(o, now = new Date()) {
  if (o.status !== 'shipped' || !o.shippedAt) return false;
  const d = new Date(o.shippedAt);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

// Đơn web đã xác nhận (confirmedAt) nhưng chưa ai nhắn cho khách (chưa có
// messagedAt, chưa tick bỏ qua) — vd xác nhận trên PC không có SMS. Thẻ đơn gắn
// chip "Chưa nhắn khách" để máy khác (điện thoại có SIM) nhắn bù; gửi/copy tin ở
// bất cứ máy nào cũng ghi messagedAt và chip tự mất trên mọi máy.
// Audit 06/12 (A3): chip sống qua MỌI trạng thái (nấu xong, đã giao…) cho tới khi
// nhắn hoặc bỏ qua, chỉ trừ đơn đã huỷ — trước đây chip mất ngay khi đơn rời
// "Chờ xử lý" nên tin "Đơn đã xong" gần như không bao giờ nhắn được.
export const needsCustomerMessage = (o) =>
  o?.source === 'web' && !!o?.confirmedAt && o?.status !== 'cancelled' && !o?.messagedAt && !o?.messageSkippedAt;

// Đơn web còn "chưa nhận": đang chờ xử lý, chưa ai bấm Nhận đơn (chưa có
// receivedAt) và còn mới trong 7 ngày. Dùng chung cho thông báo nổi lúc đơn
// đến VÀ vòng nhắc lại định kỳ ở App (audit 06/12 A1; tách thành hàm dùng
// chung khi sửa R1 của PR #114 để hai nơi không lệch nhau).
export const isUnhandledWebOrder = (o, nowMs = Date.now()) =>
  o?.source === 'web' &&
  o?.status === 'pending' &&
  !o?.receivedAt &&
  nowMs - new Date(o?.createdAt).getTime() < 7 * 86400000;

// Bước trước của từng trạng thái, dùng cho nút "quay lại" trên thẻ đơn.
// Riêng "shipped": đơn giao hàng quay về "delivering", đơn đến lấy quay về "done" —
// OrdersPage tự phân biệt theo loại đơn (xem previousStatus ở đó), ở đây giữ giá trị của đơn đến lấy.
export const PREVIOUS_STATUS = { done: 'pending', delivering: 'done', shipped: 'done', cancelled: 'pending', failed: 'delivering' };

export const PAYMENT_METHODS = [
  { id: 'cash', label: 'Tiền mặt' },
  { id: 'transfer', label: 'Chuyển khoản' },
  { id: 'payid', label: 'PayID' },
];

export const paymentLabel = (id) => PAYMENT_METHODS.find((m) => m.id === id)?.label ?? null;
