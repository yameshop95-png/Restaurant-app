// Phiếu làm hàng: gom các đơn theo TUẦN bán hàng để bếp biết tuần đó phải làm bao nhiêu mỗi món.
// Tuần = Thứ 2 00:00 → Chủ nhật 24:00 chứa ngày bán Thứ 7 — cùng định nghĩa "đợt" với Báo cáo
// (startOfWeek ở lib/stats); ngày xếp đơn = deliverAt ?? createdAt (trùng saleDate).
// "Cần làm" chỉ tính đơn Chờ xử lý (pending); đơn đã Hoàn thành không cộng vào tổng làm.
import { dishKey, dishLabel } from './dishKey.js';
import { sellingSaturdays } from './sellingWeek.js';
import { startOfWeek } from './stats.js';

// Đợt bán liên quan tại `now` theo helper DÙNG CHUNG (lib/sellingWeek, D-d):
// Chủ nhật trả cả đợt vừa xong (thứ Bảy hôm qua) lẫn đợt tới kèm nhãn ngày,
// để Phiếu làm hàng ghi rõ đang xem đợt nào như Màn hình chính/Báo cáo.
// Phần tử có kind 'just-finished'/'current' khớp khoá tuần hiện tại của
// prepWeeks; phần tử 'next' khớp khoá tuần kế tiếp.
export function prepSellingRuns(now = new Date()) {
  return sellingSaturdays(now).map((r) => ({
    ...r,
    weekKey: weekKeyOf(r.saturday),
  }));
}

// Đơn tính là ĐÃ XÁC NHẬN cho phiếu làm hàng (D-e, audit 06/12): đơn chờ xử lý
// chỉ được tính khi đã qua bước xác nhận — đơn web phải có confirmedAt (đúng
// isCookingOrder ở lib/batches), đơn nhân viên nhập tay coi như đã xác nhận
// ngay. Đơn ở trạng thái khác (done…) đã qua xác nhận rồi. Đơn web còn nằm
// trong hộp thư (chưa xác nhận) KHÔNG cộng vào tổng món — bếp khỏi làm thừa
// cho đơn có thể bị từ chối/huỷ — mà đếm riêng thành "+N chờ xác nhận".
export const isConfirmedForPrep = (o) => o.status !== 'pending' || o.source !== 'web' || !!o.confirmedAt;

const pad = (n) => String(n).padStart(2, '0');
export const dayKeyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const whenOf = (o) => new Date(o.deliverAt ?? o.createdAt);
const ACTIVE = new Set(['pending', 'done']);

// Khoá tuần = ngày Thứ 2 của tuần chứa ngày đó (YYYY-MM-DD, giờ máy)
export const weekKeyOf = (d) => dayKeyOf(startOfWeek(d));

// Nhãn tuần theo ngày bán Thứ 7 của tuần đó: "Thứ 7 05/12"
export function weekLabel(key) {
  const [y, m, d] = key.split('-').map(Number);
  const sat = new Date(y, m - 1, d + 5);
  return `Thứ 7 ${pad(sat.getDate())}/${pad(sat.getMonth() + 1)}`;
}

// Các tuần từ tuần này trở đi có đơn chưa giao / chưa lấy, kèm số đơn còn chờ
export function prepWeeks(orders, now = new Date()) {
  const currentKey = weekKeyOf(now);
  const weeks = new Map();
  for (const o of orders) {
    if (!ACTIVE.has(o.status)) continue;
    const k = weekKeyOf(whenOf(o));
    if (k < currentKey && o.status !== 'pending') continue;
    // Đơn chờ của tuần đã qua (bị trễ) gộp vào tuần này để không bị sót
    const key = k < currentKey ? currentKey : k;
    const w = weeks.get(key) ?? { key, pending: 0, done: 0 };
    w[o.status === 'pending' ? 'pending' : 'done'] += 1;
    weeks.set(key, w);
  }
  return [...weeks.values()].sort((a, b) => a.key.localeCompare(b.key)).map((w) => ({ ...w, label: weekLabel(w.key) }));
}

// Phiếu của một tuần: tổng phần mỗi món phải làm (đơn chờ) và ghi chú món
export function prepSheet(orders, key, now = new Date()) {
  const currentKey = weekKeyOf(now);
  const list = orders
    .filter((o) => {
      if (!ACTIVE.has(o.status)) return false;
      const k = weekKeyOf(whenOf(o));
      return k === key || (key === currentKey && k < currentKey && o.status === 'pending');
    })
    .sort((a, b) => whenOf(a) - whenOf(b));
  // Gộp món theo dishKey dùng chung với Báo cáo/Màn hình chính (D-e) — trước
  // đây gộp theo tên thô nên đổi tên món giữa tuần là phiếu tách 2 dòng, số
  // lệch hẳn Báo cáo. Tên hiển thị: biến thể bán nhiều nhất trong nhóm
  // (dishLabel với thực đơn rỗng → dùng biến thể đó, như summarize ở stats).
  const items = new Map();
  const pendingAll = list.filter((o) => o.status === 'pending');
  const pending = pendingAll.filter(isConfirmedForPrep);
  const unconfirmed = pendingAll.filter((o) => !isConfirmedForPrep(o));
  for (const o of pending) {
    for (const it of o.items ?? []) {
      const key = dishKey(it.name);
      const row = items.get(key) ?? { key, name: it.name, qty: 0, notes: new Map(), variants: new Map() };
      row.qty += Number(it.qty) || 0;
      row.variants.set(it.name, (row.variants.get(it.name) ?? 0) + (Number(it.qty) || 0));
      const note = (it.note ?? '').trim();
      if (note) row.notes.set(note, (row.notes.get(note) ?? 0) + (Number(it.qty) || 0));
      items.set(key, row);
    }
  }
  return {
    key,
    items: [...items.values()]
      .map((r) => {
        let best = r.name;
        let bestQty = -1;
        for (const [variant, vQty] of r.variants) {
          if (vQty > bestQty) {
            best = variant;
            bestQty = vQty;
          }
        }
        return {
          key: r.key,
          name: dishLabel(r.key, [], best),
          qty: r.qty,
          notes: [...r.notes.entries()].map(([note, qty]) => ({ note, qty })),
        };
      })
      .sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, 'vi')),
    // pendingCount = số đơn chờ ĐÃ xác nhận (đúng số đơn làm nên tổng món ở trên)
    pendingCount: pending.length,
    unconfirmedCount: unconfirmed.length,
    doneCount: list.length - pendingAll.length,
    pickup: pending.filter((o) => o.type !== 'delivery').length,
    delivery: pending.filter((o) => o.type === 'delivery').length,
    portions: [...items.values()].reduce((s, r) => s + r.qty, 0),
  };
}

// "Danh sách thêm": phần TĂNG thêm của từng món so với mốc đã in
// (markItems = { tên món: số phần tại thời điểm in }). Chỉ hiện phần tăng —
// món giảm đi (đơn huỷ sau khi in) không hiện vì bếp đã làm theo phiếu in rồi.
export function prepDelta(items, markItems) {
  if (!markItems) return [];
  return (items ?? [])
    .map((it) => ({ name: it.name, add: it.qty - (Number(markItems[it.name]) || 0) }))
    .filter((r) => r.add > 0);
}

// Mốc in lưu trên cài đặt quán (shop_settings.prepPrintMarks) để mọi máy của quán
// thấy cùng một mốc: { [khoá tuần]: { items: { tên món: số phần }, printedAt } }.
// Ghi mốc mới cho một tuần; bỏ mốc của các tuần cũ hơn tuần hiện tại
// (mốc của tuần sau đã in trước thì giữ lại).
export function withPrintMark(marks, key, items, printedAt, currentKey) {
  const kept = Object.fromEntries(Object.entries(marks ?? {}).filter(([k]) => k >= currentKey));
  return {
    ...kept,
    [key]: { items: Object.fromEntries((items ?? []).map((it) => [it.name, it.qty])), printedAt },
  };
}
