// Giờ giấc cho bot Messenger. Dùng giờ Sydney giống hàm place_web_order trên máy chủ
// (Melbourne và Albury–Wodonga cùng múi giờ, cùng đổi giờ mùa hè).
export const TZ = 'Australia/Sydney';

const pad = (n) => String(n).padStart(2, '0');

const fmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

// Ngày giờ theo giờ quán: { key: 'YYYY-MM-DD', time: 'HH:MM', mins }
export function localParts(date) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const hour = p.hour === '24' ? '00' : p.hour;
  return { key: `${p.year}-${p.month}-${p.day}`, time: `${hour}:${p.minute}`, mins: Number(hour) * 60 + Number(p.minute) };
}

// Thứ trong tuần của một ngày dạng 'YYYY-MM-DD' (0 = Chủ nhật, 6 = Thứ 7)
export function dowOfKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function addDaysKey(key, n) {
  const [y, m, d] = key.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

function offsetMinutes(utcMs) {
  const p = localParts(new Date(utcMs));
  const [y, m, d] = p.key.split('-').map(Number);
  const asUtc = Date.UTC(y, m - 1, d, Math.floor(p.mins / 60), p.mins % 60);
  return Math.round((asUtc - Math.floor(utcMs / 60000) * 60000) / 60000);
}

// Giờ quán ('YYYY-MM-DD', 'HH:MM') → Date (UTC)
export function zonedToDate(key, time) {
  const [y, m, d] = key.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let ms = guess - offsetMinutes(guess) * 60000;
  ms = guess - offsetMinutes(ms) * 60000; // chỉnh lại quanh lúc đổi giờ mùa hè
  return new Date(ms);
}

export const minsOf = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + (m || 0);
};
export const hhmm = (mins) => `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`;

// Cài đặt "Website đặt món" của quán, điền mặc định giống place_web_order
export function webSettings(shop) {
  const w = shop?.webOrdering ?? {};
  return {
    enabled: w.enabled !== false,
    leadMinutes: Math.max(0, Number.isFinite(Number(w.leadMinutes)) ? Number(w.leadMinutes) : 30),
    deliveryDay: Number.isFinite(Number(w.deliveryDay)) ? Number(w.deliveryDay) : 6,
    deliveryStart: w.deliveryStart || '08:00',
    deliveryEnd: w.deliveryEnd || '12:00',
    deliveryCutoff: w.deliveryCutoff || '20:00',
    closedDates: Array.isArray(w.closedDates) ? w.closedDates : [],
  };
}

// Buổi giao hàng gần nhất còn nhận đơn (trước giờ chốt của hôm trước). null nếu không có trong 3 tuần.
export function nextDelivery(now, web) {
  const today = localParts(now).key;
  for (let i = 0; i < 22; i++) {
    const key = addDaysKey(today, i);
    if (dowOfKey(key) !== web.deliveryDay || web.closedDates.includes(key)) continue;
    if (now.getTime() >= zonedToDate(addDaysKey(key, -1), web.deliveryCutoff).getTime()) continue;
    return { key, start: web.deliveryStart, end: web.deliveryEnd, cutoffKey: addDaysKey(key, -1) };
  }
  return null;
}

export const PICKUP_OPEN = '06:00';
export const PICKUP_CLOSE = '21:00';

// Giờ sớm nhất được lấy: bây giờ + số phút đặt trước
export function earliestPickup(now, web) {
  return new Date(now.getTime() + web.leadMinutes * 60000);
}

// Thứ 7 gần nhất còn giờ lấy, với các giờ gợi ý (lọc theo giờ đặt trước). null nếu không có trong 2 tuần.
export function nextPickupDay(now, web, slots) {
  const today = localParts(now).key;
  const earliest = earliestPickup(now, web).getTime();
  for (let i = 0; i < 15; i++) {
    const key = addDaysKey(today, i);
    if (dowOfKey(key) !== 6 || web.closedDates.includes(key)) continue;
    const times = slots.filter((t) => zonedToDate(key, t).getTime() >= earliest);
    if (times.length) return { key, times };
  }
  return null;
}

// Đọc ngày giờ khách gõ: "9h30", "10:00", "9am", "thứ 7 9h", "sat 10am", "20/12 9h"...
// Trả { key, time } theo giờ quán, hoặc null nếu không thấy giờ.
const WEEKDAYS = [
  [0, /\b(chu nhat|cn|sunday|sun)\b/],
  [1, /\b(thu 2|thu hai|t 2|monday|mon)\b/],
  [2, /\b(thu 3|thu ba|t 3|tuesday|tue|tues)\b/],
  [3, /\b(thu 4|thu tu|t 4|wednesday|wed)\b/],
  [4, /\b(thu 5|thu nam|t 5|thursday|thur|thurs)\b/],
  [5, /\b(thu 6|thu sau|t 6|friday|fri)\b/],
  [6, /\b(thu 7|thu bay|t 7|saturday|sat)\b/],
];

// text: chữ khách gõ (chưa bỏ dấu). normFn: hàm bỏ dấu của parse.js (truyền vào để khỏi import vòng).
export function parseWhen(text, now, defaultKey, normFn = (x) => x) {
  const today = localParts(now).key;
  let key = null;
  const dm = String(text).match(/\b(\d{1,2})\s*[/.-]\s*(\d{1,2})\b(?!\s*(?:am|pm|h|g)\b)/i);
  if (dm) {
    const day = Number(dm[1]);
    const month = Number(dm[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      let year = Number(today.slice(0, 4));
      let k = `${year}-${pad(month)}-${pad(day)}`;
      if (k < today) k = `${year + 1}-${pad(month)}-${pad(day)}`;
      key = k;
    }
  }
  const rest = normFn(dm ? String(text).replace(dm[0], ' ') : String(text));
  if (!key) {
    if (/\b(hom nay|today)\b/.test(rest)) key = today;
    else if (/\b(mai|ngay mai|tomorrow)\b/.test(rest)) key = addDaysKey(today, 1);
    else {
      for (const [dow, re] of WEEKDAYS) {
        if (re.test(rest)) {
          for (let i = 0; i < 7; i++) {
            const k = addDaysKey(today, i);
            if (dowOfKey(k) === dow) {
              key = k;
              break;
            }
          }
          break;
        }
      }
    }
  }
  // Giờ: 9h, 9h30, 9:30, 9 30am, 9am, 14h
  const withoutDays = rest.replace(/\b(thu|t)\s*[2-7]\b/g, ' ');
  const tm =
    withoutDays.match(/\b(\d{1,2})\s*(?:h|g|gio|:)\s*(\d{2})?\s*(am|pm|sang|chieu|toi)?\b/) ||
    withoutDays.match(/\b(\d{1,2})(?:\s*[:.]\s*(\d{2}))?\s*(am|pm)\b/);
  if (!tm) return null;
  let h = Number(tm[1]);
  const mi = Number(tm[2] ?? 0);
  const suffix = tm[3];
  if ((suffix === 'pm' || suffix === 'chieu' || suffix === 'toi') && h < 12) h += 12;
  if (suffix === 'am' && h === 12) h = 0;
  if (h > 23 || mi > 59) return null;
  return { key: key ?? defaultKey ?? today, time: `${pad(h)}:${pad(mi)}` };
}
