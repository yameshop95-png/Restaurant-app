// Gom đợt giao tự động cho hàng "Chờ nấu" (Giai đoạn 2 của quy trình giao hàng).
// Nguyên tắc Paul đã chốt: code tự tính và sắp sẵn, Paul chỉ nhìn danh sách và làm theo —
// ưu tiên giờ giao trước, rồi đến địa chỉ tiện giao, mỗi đợt tối đa 15 đơn.
// Thứ tự trong ngày tái dùng đúng thuật toán lộ trình của planRoute (khung giờ → vùng →
// điểm gần trước), nên thứ tự bếp nấu theo đợt khớp thứ tự xe chạy sau đó.
import { planRoute } from './route.js';
import { deadlineOf } from './due.js';
import { weekKeyOf } from './prep.js';

// Mỗi đợt giao tối đa 15 đơn (Paul gom tầm 10–15 đơn tiện đường một chuyến)
export const BATCH_MAX = 15;
// Giờ chốt đơn mặc định khi Cài đặt website chưa có deliveryCutoff — khớp mặc
// định trong WebOrderingSettings.jsx và SQL place_web_order ('20:00').
// D-f (audit 06/12): isLateOrder ĐỌC giờ chốt từ webOrdering.deliveryCutoff,
// không viết cứng nữa — Paul đổi giờ chốt trong Cài đặt thì "đơn trễ" đổi theo.
// (Trước đây viết cứng 22:00 trong khi cài đặt mặc định 20:00 — D5.)
export const DEFAULT_LATE_CUTOFF = '20:00';

// Giờ chốt (Date) của tối hôm trước ngày giao `d`, theo webOrdering.deliveryCutoff
export function lateCutoffOf(deliverAtIso, webOrdering = null) {
  const raw = webOrdering?.deliveryCutoff || DEFAULT_LATE_CUTOFF;
  const [h, m] = String(raw).split(':').map(Number);
  const d = new Date(deliverAtIso);
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() - 1,
    Number.isFinite(h) ? h : 20,
    Number.isFinite(m) ? m : 0,
    0,
    0,
  );
}

const pad = (n) => String(n).padStart(2, '0');
// Khoá ngày theo giờ máy: 'YYYY-MM-DD'
export const dayKeyOf = (iso) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Đơn thuộc hàng "Chờ nấu": đang chờ xử lý và đã xác nhận.
// Đơn web chỉ vào hàng nấu sau khi đã bấm "Xác nhận & nhắn khách" (có confirmedAt);
// đơn nhân viên tự nhập coi như đã xác nhận ngay từ đầu. Đơn web chưa xác nhận
// chỉ hiện ở mục "Chờ xử lý".
export const isCookingOrder = (o) => o.status === 'pending' && (o.source !== 'web' || !!o.confirmedAt);

// Hai trạm "Chờ xử lý" và "Chờ nấu" tách hẳn nhau, một đơn chờ chỉ nằm ở đúng một trạm:
// "Chờ xử lý" là hộp thư đến (đơn web chưa xác nhận — đang làm bước Nhận đơn / Nhắn khách);
// xác nhận xong đơn rời hẳn sang "Chờ nấu" và nằm chờ ở đó tới khi bếp bấm "Hoàn thành".
// Đơn nhân viên tự nhập đã xác nhận ngay từ đầu nên vào thẳng "Chờ nấu", không qua hộp thư đến.
export const isInboxOrder = (o) => o.status === 'pending' && !isCookingOrder(o);

// Đơn trễ (chỉ đơn giao hàng): giờ giao rơi vào ngày D mà đơn được tạo sau giờ chốt
// (webOrdering.deliveryCutoff, D-f) của tối D−1. Đơn chưa có giờ giao không xếp
// loại trễ (đã có chip "Thiếu giờ giao").
export function isLateOrder(order, webOrdering = null) {
  if (order.type !== 'delivery' || !order.deliverAt || !order.createdAt) return false;
  return new Date(order.createdAt).getTime() > lateCutoffOf(order.deliverAt, webOrdering).getTime();
}

// Tính đợt giao cho các đơn trong hàng chờ nấu.
// orders: danh sách đơn chờ nấu (đã lọc bằng isCookingOrder ở nơi gọi).
// geo: Map orderId -> { lat, lng, zone } | null như planRoute dùng (toạ độ đã tra sẵn
// trên máy); đơn chưa có toạ độ vẫn được xếp theo khung giờ như điểm chưa định vị.
// Trả về:
//   byOrder: Map orderId -> { dayKey, batchIndex, positionInBatch } (chỉ đơn có đợt)
//   batches: [{ dayKey, batchIndex, count, firstTime, lastTime, orderIds }] theo ngày → đợt
//   lateIds: Set orderId của đơn trễ (không vào đợt nào, hiện ở nhóm riêng)
//   lateCount: số đơn trễ
// Đơn đến lấy không bao giờ vào đợt; đơn giao thiếu giờ giao không vào đợt.
export function computeBatches(orders, geo = new Map(), webOrdering = null) {
  const eligible = orders.filter((o) => o.type === 'delivery' && o.deliverAt);
  const lateIds = new Set(eligible.filter((o) => isLateOrder(o, webOrdering)).map((o) => o.id));

  const byDay = new Map();
  for (const o of eligible) {
    if (lateIds.has(o.id)) continue;
    const key = dayKeyOf(o.deliverAt);
    if (!byDay.has(key)) byDay.set(key, []);
    byDay.get(key).push(o);
  }

  const byOrder = new Map();
  const batches = [];
  for (const dayKey of [...byDay.keys()].sort()) {
    const dayOrders = byDay.get(dayKey);
    // "now" của planRoute = đầu ngày giao, để khung giờ tính thuần theo giờ hẹn của
    // ngày đó (không dính khung "Đã trễ giờ" theo giờ xem) — thứ tự ổn định cả khi
    // xem trước từ tối hôm trước.
    const dayStart = new Date(dayOrders[0].deliverAt);
    dayStart.setHours(0, 0, 0, 0);
    const plan = planRoute(dayOrders, geo, null, dayStart, 30, webOrdering);
    const ordered = plan.slots.flatMap((s) => s.stops.map((st) => st.order));
    for (let i = 0, batchIndex = 1; i < ordered.length; i += BATCH_MAX, batchIndex += 1) {
      const chunk = ordered.slice(i, i + BATCH_MAX);
      chunk.forEach((o, j) => byOrder.set(o.id, { dayKey, batchIndex, positionInBatch: j + 1 }));
      // Nhãn giờ của đợt là KHUNG phải giao: từ giờ hẹn/khung sớm nhất tới HẠN
      // CHÓT muộn nhất (deadlineOf, A5) — đợt toàn đơn web hiện "08:00–12:00"
      // thay vì "08:00–08:00" như trước.
      const starts = chunk.map((o) => o.deliverAt).sort();
      const ends = chunk.map((o) => deadlineOf(o, webOrdering)).sort();
      batches.push({
        dayKey,
        batchIndex,
        count: chunk.length,
        firstTime: starts[0],
        lastTime: ends[ends.length - 1],
        orderIds: chunk.map((o) => o.id),
      });
    }
  }
  return { byOrder, batches, lateIds, lateCount: lateIds.size };
}

// A8 (audit 06/12): nhãn ngày của một đợt giao, vd "T7 12/12" — dùng khi Chờ nấu
// có nhiều ngày giao để hai đợt cùng số không bị trùng nhãn.
const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
export function batchDayLabel(dayKey) {
  const [y, m, d] = dayKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return `${WEEKDAY_VI[date.getDay()]} ${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`;
}

// A8: tách hàng Chờ nấu thành tuần bán HIỆN TẠI (gồm cả đơn tồn từ tuần trước)
// và TUẦN SAU — nhóm tuần sau gập ở cuối danh sách, bếp khỏi rối mắt.
export function splitCookingWeeks(orders, now = new Date()) {
  const currentKey = weekKeyOf(now);
  const current = [];
  const next = [];
  for (const o of orders) {
    const k = weekKeyOf(new Date(o.deliverAt ?? o.createdAt));
    (k > currentKey ? next : current).push(o);
  }
  return { current, next };
}
