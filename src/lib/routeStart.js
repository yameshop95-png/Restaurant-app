// Điểm xuất phát của lộ trình giao — "xe đang ở đâu, lúc mấy giờ".
//
// Trước đây điểm xuất phát chỉ là vị trí GPS của lần bấm nút gần nhất, lưu trong
// màn Đơn ship: giao xong vài điểm mà không bấm lại thì app vẫn tính từ chỗ cũ,
// nên thứ tự các điểm còn lại bị xáo (backtest: chuyến dài thêm ~12%, trễ nhiều
// hơn), và chuyển sang tab khác rồi quay lại là mất luôn điểm xuất phát.
//
// Nay app tự nhớ MỐC GẦN NHẤT mà nó biết chắc xe ở đâu, theo các lần bấm TRÊN
// CHÍNH MÁY NÀY (không lấy từ máy khác — hai người cùng đi giao thì mỗi máy một mốc):
//   'gps'  — vừa bấm "Lấy vị trí GPS";
//   'stop' — vừa bấm "Đã giao xong" / "Giao không được" ở một điểm có toạ độ;
//   'shop' — vừa bấm "Đã mang đi" (đang chất hàng ở quán), hoặc chưa có mốc nào.
// Mốc lưu trong localStorage nên đổi tab / mở lại app không mất; quá ANCHOR_MAX_AGE
// thì coi như không còn biết xe ở đâu và quay về điểm quán.
const KEY = 'restaurant-app.routeStart';
export const ANCHOR_MAX_AGE_MS = 90 * 60000;
const CLOCK_SLACK_MS = 2 * 60000;

const valid = (a) =>
  !!a && typeof a.lat === 'number' && typeof a.lng === 'number' && Number.isFinite(a.lat) && Number.isFinite(a.lng);

// Mốc đang dùng được: còn mới (≤ 90 phút) và có toạ độ. Không thì trả null.
export function liveAnchor(anchor, nowMs = Date.now()) {
  if (!valid(anchor) || typeof anchor.at !== 'number') return null;
  // `nowMs` của màn hình chỉ nhảy 30 giây một lần nên mốc vừa bấm có thể "mới hơn bây
  // giờ" vài chục giây — vẫn hợp lệ. Lệch quá 2 phút về tương lai thì coi là mốc hỏng.
  const age = nowMs - anchor.at;
  return age >= -CLOCK_SLACK_MS && age <= ANCHOR_MAX_AGE_MS ? anchor : null;
}

// Điểm xuất phát để xếp lộ trình: mốc gần nhất còn dùng được, không có thì điểm
// quán (shop: { lat, lng, label } | null), không có nữa thì null (app bắt đầu từ
// đơn tiện nhất). Trả { lat, lng, label, kind, at } — at = null nghĩa là "xe ở đó
// ngay bây giờ".
export function resolveStart(anchor, shop, nowMs = Date.now()) {
  const live = liveAnchor(anchor, nowMs);
  if (live) return live;
  return valid(shop) ? { lat: shop.lat, lng: shop.lng, label: shop.label ?? 'Quán', kind: 'shop', at: null } : null;
}

export const gpsAnchor = (pos, at = Date.now()) => ({ lat: pos.lat, lng: pos.lng, label: pos.label ?? 'Vị trí hiện tại (GPS)', kind: pos.kind ?? 'gps', at });

// Vừa xong một điểm dừng có toạ độ: xe đang ở đó
export const stopAnchor = (order, g, at = Date.now()) =>
  valid(g) ? { lat: g.lat, lng: g.lng, label: `điểm vừa giao #${order.number} · ${order.customer?.name || 'Khách'}`, kind: 'stop', at } : null;

// Vừa chất hàng lên xe ở quán
export const loadAnchor = (shop, at = Date.now()) =>
  valid(shop) ? { lat: shop.lat, lng: shop.lng, label: shop.label ?? 'Quán', kind: 'shop', at } : null;

export function loadStoredAnchor() {
  try {
    const a = JSON.parse(localStorage.getItem(KEY));
    return valid(a) ? a : null;
  } catch {
    return null;
  }
}

export function storeAnchor(anchor) {
  try {
    if (anchor) localStorage.setItem(KEY, JSON.stringify(anchor));
    else localStorage.removeItem(KEY);
  } catch {
    // bộ nhớ đầy / chế độ riêng tư: mốc chỉ sống trong phiên này
  }
}
