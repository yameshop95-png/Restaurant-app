import { dishKey, dishLabel } from './dishKey';
import { isShippedToday } from './orderStatus';
import { saleDate } from './saleDate';
import { sellingSaturdays } from './sellingWeek';

// Mốc đầu tuần: 00:00 sáng thứ Hai theo giờ máy. Số liệu "tuần này" tự reset tại mốc này.
export function startOfWeek(now = new Date()) {
  const d = new Date(now);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysSinceMonday);
  return d;
}

// --- "Chưa thu" DÙNG CHUNG (D-c, audit 06/12) --------------------------------
// Trước đây Chốt ca, lộ trình, Màn hình chính và Công nợ mỗi nơi một định nghĩa
// "chưa thu" nên cùng một tuần mà bốn số khác nhau (D1). Nay mọi nơi gọi qua
// hai hàm này: isUnpaidOrder là định nghĩa gốc (chưa trả tiền + chưa huỷ — cờ
// `paid` riêng, KHÔNG gắn với trạng thái giao), unpaidOrders lọc theo KỲ:
//   'today' — ngày giao/tạo (deliverAt ?? createdAt) là hôm nay (Chốt ca)
//   'trip'  — đã giao xong HÔM NAY theo shippedAt (điểm dừng / chuyến hôm nay)
//   'week'  — ngày bán (saleDate) trong tuần này (Màn hình chính)
//   'older' — ngày bán trước tuần này (Màn hình chính: nợ các tuần trước)
//   'all'   — mọi đơn chưa thu chưa huỷ
//   'due'   — ĐÃ TỚI ngày giao và đã giao/đã xong (shipped/done/failed, hoặc
//             delivering đã quá ngày giao): chỉ những đơn này mới là NỢ thật
//             (Công nợ, H1 audit PR 3) — đơn đặt trước cho tuần sau, dù chưa
//             trả, chưa phải nợ vì khách trả lúc nhận hàng.
// Mỗi màn giữ nguyên kỳ như cũ, chỉ dùng chung định nghĩa gốc để không lệch nhau.
export const isUnpaidOrder = (o) => !!o && !o.paid && o.status !== 'cancelled';

const sameLocalDay = (iso, now) => {
  if (!iso) return false;
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
};

export function unpaidOrders(allOrders, period = 'all', now = new Date()) {
  const list = (allOrders ?? []).filter(isUnpaidOrder);
  if (period === 'today') return list.filter((o) => sameLocalDay(o.deliverAt ?? o.createdAt, now));
  if (period === 'trip') return list.filter((o) => isShippedToday(o, now));
  if (period === 'week' || period === 'older') {
    const weekStart = startOfWeek(now);
    if (period === 'week') {
      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 7);
      return list.filter((o) => {
        const d = saleDate(o);
        return d >= weekStart && d < weekEnd;
      });
    }
    return list.filter((o) => saleDate(o) < weekStart);
  }
  if (period === 'due') {
    const startToday = new Date(now);
    startToday.setHours(0, 0, 0, 0);
    const endToday = new Date(startToday);
    endToday.setDate(endToday.getDate() + 1);
    return list.filter((o) => {
      const d = saleDate(o);
      if (d >= endToday) return false; // chưa tới ngày giao → chưa phải nợ
      if (o.status === 'shipped' || o.status === 'done' || o.status === 'failed') return true;
      // Đang giao mà đã quá ngày giao: hàng đã ra khỏi quán quá hạn hẹn → là nợ
      return o.status === 'delivering' && d < startToday;
    });
  }
  return list; // 'all'
}

export function unpaidSummary(allOrders, period = 'all', now = new Date()) {
  const list = unpaidOrders(allOrders, period, now);
  return { list, total: list.reduce((sum, o) => sum + orderTotal(o), 0), count: list.length };
}

export const itemsTotal = (order) => order.items.reduce((sum, i) => sum + i.price * i.qty, 0);
// Số tiền khách trả: tiền món + phí ship − giảm giá
export const orderTotal = (order) => itemsTotal(order) + (order.shippingFee || 0) - (order.discount || 0);

export function summarize(allOrders, now = new Date(), menu = []) {
  // QUY ƯỚC DOANH THU TUẦN (D-j, audit 06/12 — ghi rõ theo đúng code hiện tại,
  // PR 6 chỉ ghi lại quy ước, KHÔNG đổi con số):
  //   - Loại duy nhất bị trừ ra là đơn ĐÃ HUỶ (status 'cancelled').
  //   - Đơn web CHƯA XÁC NHẬN (vẫn 'pending', chưa có confirmedAt) VẪN tính
  //     vào doanh thu tuần — số tuần vì vậy là doanh thu KỲ VỌNG của đợt,
  //     gồm cả đơn còn có thể bị từ chối/huỷ về sau.
  //   - Đơn GIAO KHÔNG ĐƯỢC (status 'failed') VẪN tính vào doanh thu tuần
  //     chừng nào chưa bị huỷ — khách hẹn giao lại vẫn là doanh thu của đợt.
  //   - Tuần của một đơn tính theo ngày bán saleDate (ngày giao
  //     deliverAt ?? createdAt), không theo ngày tạo (từ PR #84).
  const orders = allOrders.filter((o) => o.status !== 'cancelled');
  const weekStart = startOfWeek(now);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 7);
  // "Tuần này" = TUẦN GIAO hiện tại (saleDate, quy ước PR #80): đơn tạo tuần trước mà
  // giao thứ Bảy này vẫn tính vào tuần này; đơn tạo tuần này mà giao tuần sau thì chưa.
  const weekOrders = orders.filter((o) => {
    const d = saleDate(o);
    return d >= weekStart && d < weekEnd;
  });

  // Gộp số lượng + doanh thu theo từng món trong tuần bằng dishKey dùng chung với
  // Báo cáo (trước đây gộp theo tên thô nên cùng một món tách nhiều dòng, số lệch
  // hẳn với tab Báo cáo). Tên hiển thị: tên thực đơn nếu có, không thì biến thể
  // bán nhiều nhất trong nhóm — như dishTotals ở lib/report.js.
  const byItem = new Map();
  for (const order of weekOrders) {
    for (const { name, qty, price } of order.items) {
      const key = dishKey(name);
      const row = byItem.get(key) ?? { key, name, qty: 0, revenue: 0, variants: new Map() };
      row.qty += qty;
      row.revenue += qty * price;
      row.variants.set(name, (row.variants.get(name) ?? 0) + qty);
      byItem.set(key, row);
    }
  }
  const weekItems = [...byItem.values()].map((row) => {
    let best = row.name;
    let bestQty = -1;
    for (const [variant, vQty] of row.variants) {
      if (vQty > bestQty) {
        best = variant;
        bestQty = vQty;
      }
    }
    return { name: dishLabel(row.key, menu, best), qty: row.qty, revenue: row.revenue };
  });
  // Xếp theo DOANH THU giảm dần (quy ước Paul chốt), bằng nhau thì theo số lượng
  weekItems.sort((a, b) => b.revenue - a.revenue || b.qty - a.qty);

  const sumOf = (list) => list.reduce((sum, o) => sum + orderTotal(o), 0);
  const weekPaid = weekOrders.filter((o) => o.paid);
  // "Chưa thu" qua hàm dùng chung (D-c): 'week' = ngày bán trong tuần này,
  // 'older' = ngày bán trước tuần này — cùng tập với weekOrders/olderUnpaid cũ
  // vì `orders` ở đây đã loại đơn huỷ.
  const weekUnpaid = unpaidSummary(orders, 'week', now);
  const olderUnpaid = unpaidSummary(orders, 'older', now);

  return {
    weekStart,
    // D-d: đợt thứ Bảy liên quan theo helper DÙNG CHUNG (lib/sellingWeek) —
    // Chủ nhật trả cả đợt vừa xong lẫn đợt tới kèm nhãn ngày, để Màn hình
    // chính không lệch định nghĩa "tuần này" với Báo cáo/Phiếu làm hàng.
    sellingRuns: sellingSaturdays(now),
    weekPaid: { total: sumOf(weekPaid), count: weekPaid.length },
    weekUnpaid: { total: weekUnpaid.total, count: weekUnpaid.count },
    olderUnpaid: { total: olderUnpaid.total, count: olderUnpaid.count },
    weekOrderCount: weekOrders.length,
    weekRevenue: weekOrders.reduce((sum, o) => sum + orderTotal(o), 0),
    allTimeRevenue: orders.reduce((sum, o) => sum + orderTotal(o), 0),
    allTimeOrderCount: orders.length,
    weekItems,
  };
}

// Chốt ca: tiền đã thu hôm nay theo từng cách thanh toán (theo lúc bấm "Đã thanh toán"),
// tách thêm current (đơn bán tuần này) / debt (thu nợ đơn tuần trước) — issue #121,
// và tiền còn phải thu của các đơn giao / tạo hôm nay.
export function dailyCollection(allOrders, now = new Date()) {
  const sameDay = (iso) => iso && new Date(iso).toDateString() === now.toDateString();
  const orders = allOrders.filter((o) => o.status !== 'cancelled');
  const paid = orders.filter((o) => o.paid && sameDay(o.paidAt));
  const sumOf = (list) => list.reduce((sum, o) => sum + orderTotal(o), 0);
  const byMethod = (list, method) => {
    const picked = list.filter((o) => (o.paymentMethod ?? null) === method);
    return { total: sumOf(picked), count: picked.length };
  };
  const group = (list) => ({
    total: sumOf(list),
    count: list.length,
    cash: byMethod(list, 'cash'),
    transfer: byMethod(list, 'transfer'),
    payid: byMethod(list, 'payid'),
    unknown: byMethod(list, null),
  });
  // Issue #121: tiền thu hôm nay chia theo TUẦN BÁN của đơn (saleDate), không
  // theo lúc trả. Đơn bán trước tuần này mà hôm nay mới trả = "thu nợ tuần
  // trước" (debt); còn lại (tuần này, hoặc trả trước cho tuần sau) = current.
  // Tổng ngày và các trường theo cách trả vẫn gộp cả hai — khớp két tiền.
  const weekStart = startOfWeek(now);
  const debtList = paid.filter((o) => saleDate(o) < weekStart);
  const currentList = paid.filter((o) => !(saleDate(o) < weekStart));
  // Còn phải thu của hôm nay qua hàm "chưa thu" dùng chung, kỳ 'today'
  // (deliverAt ?? createdAt là hôm nay — đúng kỳ Chốt ca như cũ).
  const unpaid = unpaidSummary(orders, 'today', now);
  return {
    ...group(paid),
    current: group(currentList),
    debt: group(debtList),
    unpaid: { total: unpaid.total, count: unpaid.count },
  };
}

// Tiền đã thu theo TUẦN (thứ Hai → Chủ nhật) trong `weeks` tuần gần nhất, kể cả
// tuần này — tính theo LÚC BẤM "Đã thanh toán" (paidAt), cùng cách tính với Chốt
// ca nên cộng các ngày Chốt ca trong tuần ra đúng số này. Chia theo cách trả để
// đối chiếu két tiền mặt và tài khoản ngân hàng. Mới nhất đứng đầu.
export function weeklyCollection(allOrders, weeks = 4, now = new Date()) {
  const thisWeek = startOfWeek(now);
  const list = [];
  for (let i = 0; i < weeks; i += 1) {
    const start = new Date(thisWeek);
    start.setDate(start.getDate() - 7 * i);
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    list.push({ start, end, total: 0, count: 0, cash: 0, transfer: 0, payid: 0, unknown: 0 });
  }
  const methodKey = (m) => (m === 'cash' || m === 'transfer' || m === 'payid' ? m : 'unknown');
  for (const o of allOrders ?? []) {
    if (!o || !o.paid || o.status === 'cancelled' || !o.paidAt) continue;
    const at = new Date(o.paidAt);
    const week = list.find((w) => at >= w.start && at < w.end);
    if (!week) continue;
    const money = orderTotal(o);
    week.total += money;
    week.count += 1;
    week[methodKey(o.paymentMethod ?? null)] += money;
  }
  const sum = list.reduce(
    (acc, w) => {
      for (const k of ['total', 'count', 'cash', 'transfer', 'payid', 'unknown']) acc[k] += w[k];
      return acc;
    },
    { total: 0, count: 0, cash: 0, transfer: 0, payid: 0, unknown: 0 },
  );
  return { weeks: list, sum };
}

// $1,200.50: dấu phẩy ngăn hàng nghìn, luôn 2 số lẻ
const MONEY = new Intl.NumberFormat('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const formatMoney = (n) => `$${MONEY.format(Number(n) || 0)}`;

export const formatDay = (d) => d.toLocaleDateString('vi-VN', { weekday: 'long' });
export const formatDate = (d) =>
  d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
