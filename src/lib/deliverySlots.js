// Khung giờ giao hàng: mỗi khung (mặc định 15 phút) chỉ nhận một số đơn giao
// (mặc định 1). Khách trước chọn 7:00 thì khách sau chỉ còn 7:15, 7:30…
// Đơn đến lấy không bị giới hạn. Đơn đã huỷ và đơn "chưa hẹn giờ" (timeTbd)
// không giữ khung.
//
// Dùng chung cho website, bot Messenger và app quán. Máy chủ (place_web_order
// trong sql/delivery_slots.sql) kiểm tra lại đúng quy tắc này, nên hai khách
// bấm cùng lúc vẫn không thể lấy trùng khung.

export const SLOT_TZ = 'Australia/Sydney';

const clampInt = (v, lo, hi, dflt) => {
  const n = Math.trunc(Number(v));
  return Number.isFinite(n) && n >= lo && n <= hi ? n : dflt;
};

// Cài đặt khung lấy từ shop_settings.webOrdering (chưa có thì 15 phút / 1 đơn)
export function slotSettings(web) {
  return {
    minutes: clampInt(web?.deliverySlotMinutes, 5, 120, 15),
    max: clampInt(web?.deliverySlotMax, 1, 20, 1),
  };
}

export const minsOf = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};

export const fmtMins = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

// Ngày "YYYY-MM-DD" và số phút từ nửa đêm của một thời điểm, theo giờ quán
export function localDayMins(iso, tz = SLOT_TZ) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return { day: `${p.year}-${p.month}-${p.day}`, mins: Number(p.hour) * 60 + Number(p.minute) };
}

// Giờ bắt đầu khung chứa "mins" (khung tính từ đầu ngày: 7:00, 7:15, 7:30…)
export const slotStart = (mins, step) => Math.floor(mins / step) * step;

// Các khung trong giờ giao: bắt đầu từ deliveryStart, khung cuối phải bắt đầu
// trước deliveryEnd (08:00–12:00 → 08:00 … 11:45)
export function slotsBetween(start, end, step) {
  const out = [];
  for (let m = slotStart(minsOf(start), step); m < minsOf(end); m += step) if (m >= minsOf(start)) out.push(m);
  return out;
}

// Đếm đơn giao đang giữ từng khung của một ngày → Set các khung đã đầy
export function fullSlots(orders, day, { minutes, max }, { excludeId, tz = SLOT_TZ } = {}) {
  const count = new Map();
  for (const o of orders ?? []) {
    if (!o || o.type !== 'delivery' || o.status === 'cancelled' || o.timeTbd || !o.deliverAt) continue;
    if (excludeId && o.id === excludeId) continue;
    const at = localDayMins(o.deliverAt, tz);
    if (!at || at.day !== day) continue;
    const k = slotStart(at.mins, minutes);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return new Set([...count].filter(([, n]) => n >= max).map(([k]) => k));
}

// Khung trống gần nhất với giờ khách muốn; bằng nhau thì lấy khung sau (7:00 đầy → 7:15)
export function nearestFree(mins, slots, full) {
  const free = slots.filter((m) => !full.has(m));
  if (!free.length) return null;
  return free.reduce((best, m) => {
    const d = Math.abs(m - mins);
    const bd = Math.abs(best - mins);
    return d < bd || (d === bd && m > best) ? m : best;
  });
}

// App quán: giờ nhập tay (ngày + giờ theo máy, như ô ngày/giờ của form) rơi vào khung
// đã đủ đơn giao thì trả cảnh báo { from, to, holders, next }; không thì null.
// Chỉ để cảnh báo, không chặn lưu.
export function slotWarning({ date, time, orders, webOrdering, excludeId, tz = SLOT_TZ }) {
  const when = new Date(`${date}T${time}`);
  if (Number.isNaN(when.getTime())) return null;
  const at = localDayMins(when.toISOString(), tz);
  const cfg = slotSettings(webOrdering);
  const mine = slotStart(at.mins, cfg.minutes);
  const full = fullSlots(orders, at.day, cfg, { excludeId, tz });
  if (!full.has(mine)) return null;
  const holders = (orders ?? []).filter((o) => {
    if (!o || o.type !== 'delivery' || o.status === 'cancelled' || o.timeTbd || !o.deliverAt || o.id === excludeId) return false;
    const x = localDayMins(o.deliverAt, tz);
    return x && x.day === at.day && slotStart(x.mins, cfg.minutes) === mine;
  });
  // Khung gợi ý: giờ nhập nằm trong giờ giao của quán thì gợi ý trong giờ giao;
  // đơn tay ngoài giờ giao thì gợi ý quanh giờ đã nhập (±2 tiếng)
  const inWindow = slotsBetween(webOrdering?.deliveryStart || '08:00', webOrdering?.deliveryEnd || '12:00', cfg.minutes);
  const around = slotsBetween(fmtMins(Math.max(0, mine - 120)), fmtMins(Math.min(24 * 60, mine + 135)), cfg.minutes);
  const next = (inWindow.includes(mine) ? nearestFree(mine, inWindow, full) : null) ?? nearestFree(mine, around, full);
  // Giờ trên form là giờ của máy: đổi khung gợi ý về đúng ngày + giờ máy
  const toDevice = (m) => {
    const delta = (m - at.mins) * 60000;
    const d = new Date(when.getTime() + delta);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  return {
    from: toDevice(mine),
    to: toDevice(mine + cfg.minutes),
    holders,
    next: next == null ? null : toDevice(next),
  };
}
