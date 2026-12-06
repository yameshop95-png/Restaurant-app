// Cảnh báo giờ giao cho đơn chưa giao xong (Chờ xử lý / Hoàn thành).
export const SOON_MINUTES = 30;

const ACTIVE = new Set(['pending', 'done']);

// ── Khung giờ giao của đơn web (A5, audit 06/12) ──────────────────────────
// Đơn web GIAO HÀNG không hẹn một giờ cụ thể: khách được hứa cả khung
// (mặc định 08:00–12:00). deliverAt = giờ BẮT ĐẦU khung, deliverBy = giờ
// CUỐI khung (cuối cửa sổ giao, đọc từ deliveryEnd trong Cài đặt website).
// Mốc "trễ" của đơn có khung là deliverBy, không phải deliverAt — trước A5
// mọi đơn web bị báo "Trễ" ngay từ 08:00 dù vẫn trong khung hứa với khách.
// Đơn hẹn giờ cụ thể (đơn tay, đơn đến lấy) giữ nguyên mốc deliverAt.
export const DEFAULT_DELIVERY_END = '12:00';

// Đơn có khung giờ giao? Có deliverBy, hoặc đơn web giao hàng cũ chưa kịp
// lưu deliverBy (đơn tạo trước PR #113-4).
export function isWindowedOrder(order) {
  return !!order && order.type === 'delivery' && (!!order.deliverBy || order.source === 'web');
}

// Mốc phải giao XONG của một đơn (ISO string) — hạn chót dùng cho báo trễ,
// xếp lộ trình và gom đợt:
//  - có deliverBy → chính nó;
//  - đơn web giao hàng cũ chưa có deliverBy → giờ cuối khung theo Cài đặt
//    HIỆN TẠI (webOrdering.deliveryEnd, mặc định 12:00) đặt lên ngày của
//    deliverAt;
//  - còn lại → deliverAt (giờ hẹn cụ thể).
export function deadlineOf(order, webOrdering = null) {
  if (!order?.deliverAt) return null;
  if (order.deliverBy) return order.deliverBy;
  if (isWindowedOrder(order)) {
    const end = webOrdering?.deliveryEnd || DEFAULT_DELIVERY_END;
    const [h, m] = String(end).split(':').map(Number);
    const d = new Date(order.deliverAt);
    d.setHours(Number.isFinite(h) ? h : 12, Number.isFinite(m) ? m : 0, 0, 0);
    return d.toISOString();
  }
  return order.deliverAt;
}

// null: chưa cần lo · { level: 'soon', minutes } còn ≤ 30 phút · { level: 'overdue', minutes } đã trễ
export function dueInfo(order, now, webOrdering = null) {
  // Đơn "chưa hẹn giờ" (timeTbd): giờ trong deliverAt chỉ là giờ giữ chỗ theo
  // ngày — không bao giờ báo trễ/sắp tới giờ vì nó (F1, Claude audit PR #115)
  if (!order.deliverAt || order.timeTbd || !ACTIVE.has(order.status)) return null;
  const minutes = Math.round((new Date(deadlineOf(order, webOrdering)) - now) / 60000);
  if (minutes < 0) return { level: 'overdue', minutes: -minutes };
  if (minutes <= SOON_MINUTES) return { level: 'soon', minutes };
  return null;
}

export function formatDue({ level, minutes }) {
  const span = minutes >= 60 ? `${Math.floor(minutes / 60)} giờ ${minutes % 60} phút` : `${minutes} phút`;
  if (level === 'overdue') return minutes === 0 ? 'Đến giờ giao' : `Trễ ${span}`;
  return minutes === 0 ? 'Đến giờ giao' : `Còn ${span}`;
}

// Đơn cần giao trong `withinMinutes` tới (kể cả đơn đã trễ), hạn chót sớm nhất
// trước — đơn có khung giờ tính theo giờ cuối khung (deadlineOf, A5)
export function upcomingOrders(orders, now, withinMinutes = 60, webOrdering = null) {
  const limit = now.getTime() + withinMinutes * 60000;
  return orders
    .filter((o) => o.deliverAt && !o.timeTbd && ACTIVE.has(o.status) && new Date(deadlineOf(o, webOrdering)).getTime() <= limit)
    .sort((a, b) => deadlineOf(a, webOrdering).localeCompare(deadlineOf(b, webOrdering)));
}

// Tiếng "bíp bíp" to và dài hơn bằng Web Audio (không cần file âm thanh) + rung nếu máy hỗ trợ.
// 4 tiếng bíp 880 Hz, mỗi tiếng 0,3 giây, âm lượng 0,6 (trước đây: 2 tiếng, 0,2 giây, âm lượng 0,3).
let audioCtx;

// Trình duyệt (nhất là iPhone) chỉ cho phát âm thanh sau khi người dùng đã chạm vào trang ít nhất một lần.
// Gọi hàm này ở lần chạm đầu tiên để chuông báo đơn mới sau đó kêu được dù không ai bấm gì.
export function unlockAudio() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    // Không hỗ trợ âm thanh: bỏ qua
  }
  // Nạp sẵn tiếng chuông ở lần chạm đầu tiên để lúc đơn mới vào kêu ngay, không phải chờ tải.
  loadAlertAudio().catch(() => {
    // Không nạp được: lúc kêu sẽ dùng tiếng bíp dự phòng
  });
}

// Tiếng chuông báo đơn mới: file ghi âm thật thay cho tiếng bíp tổng hợp.
// "Bell Chime Alert" của plasterbrain, Freesound, giấy phép CC0 (dùng cho quán được):
// https://freesound.org/people/plasterbrain/sounds/419493/ — 0,67 giây, chuông cao ~740 Hz.
// Âm thanh nằm trong alertSoundData.js (base64) và được giải mã thành Blob URL lúc chạy;
// import() động để đoạn base64 ~157 KB chỉ tải khi cần kêu, không nặng thêm lúc mở app.
let alertAudioUrl;
let alertAudioLoad;
let alertAudio;

function loadAlertAudio() {
  if (alertAudioUrl) return Promise.resolve(alertAudioUrl);
  alertAudioLoad ??= import('./alertSoundData.js')
    .then(({ default: base64 }) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      alertAudioUrl = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
      return alertAudioUrl;
    })
    .catch(() => {
      alertAudioLoad = null;
      return null;
    });
  return alertAudioLoad;
}

function playAlertAudio() {
  loadAlertAudio().then((url) => {
    if (!url) {
      playFallbackBeeps();
      return;
    }
    try {
      alertAudio ??= new Audio(url);
      alertAudio.currentTime = 0;
      const played = alertAudio.play();
      if (played) played.catch(() => playFallbackBeeps());
    } catch {
      playFallbackBeeps();
    }
  });
}

// Dự phòng khi file chuông không phát được (chưa mở khoá âm thanh, file lỗi…):
// dùng lại tiếng bíp tổng hợp 4 nốt 880 Hz như trước để nhân viên vẫn nghe thấy.
function playFallbackBeeps() {
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime;
    for (const start of [0, 0.35, 0.7, 1.05]) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.0001, t + start);
      gain.gain.exponentialRampToValueAtTime(0.6, t + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + start + 0.28);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t + start);
      osc.stop(t + start + 0.3);
    }
  } catch {
    // Trình duyệt không cho phát âm thanh: bỏ qua
  }
}

export function alertBeep() {
  playAlertAudio();
  navigator.vibrate?.([400, 100, 400, 100, 400]);
}
