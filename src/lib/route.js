// Sắp xếp thứ tự giao các đơn ship. Ưu tiên lần lượt:
//   1. Giờ giao sớm: chia theo khung giờ (mặc định 30 phút); đơn đã trễ giờ gom vào khung đầu tiên.
//   2. Theo vùng: trong một khung giờ, giao hết một vùng (suburb) rồi mới sang vùng khác.
//   3. Gần trước xa sau: luôn chọn điểm gần vị trí hiện tại nhất (tính từ GPS, rồi từ điểm vừa giao).
//
// Từ PR #113-4 (B7, Paul chốt 06/12): màn lộ trình hằng ngày chỉ còn MỘT cách
// xếp — theo khu vực + khung giờ (planRouteByArea bên dưới, tối ưu "kịp giờ trước,
// ít km sau" cho mọi đơn); lựa
// chọn cách xếp nằm trong Cài đặt (settings.routeMode), không còn công tắc
// trên màn lộ trình. Cách xếp theo khung giờ ở đây vẫn giữ cho đợt nấu
// (batches.js) và cho lựa chọn "Theo giờ hẹn" trong Cài đặt.
import { distanceKm } from './geo';
import { deadlineOf } from './due';
import { DEFAULT_ZONES, matchZone } from './shippingZones';

export const SLOT_OPTIONS = [15, 30, 60];

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (t) => `${pad(t.getHours())}:${pad(t.getMinutes())}`;

// Khung giờ của một đơn tính theo HẠN CHÓT (deadlineOf trong lib/due, A5):
// đơn web có khung giao thì hạn là giờ cuối khung (deliverBy), đơn hẹn giờ
// cụ thể giữ giờ hẹn. Nhờ vậy đơn web không rơi vào khung "Đã trễ giờ" ngay
// từ giờ mở khung như trước.
function slotOf(order, now, slotMinutes, webOrdering = null) {
  const t = new Date(deadlineOf(order, webOrdering)).getTime();
  if (t < now.getTime()) return { key: -Infinity, label: 'Đã trễ giờ' };
  const slotMs = slotMinutes * 60000;
  // Chia khung tính từ nửa đêm theo giờ máy, để khung 60 phút luôn bắt đầu ở phút :00
  const midnight = new Date(t).setHours(0, 0, 0, 0);
  const start = midnight + Math.floor((t - midnight) / slotMs) * slotMs;
  const range = `${hhmm(new Date(start))} – ${hhmm(new Date(start + slotMs))}`;
  // Đơn hẹn ngày khác hôm nay (vd đơn ngày mai đã mang đi sớm): ghi thêm ngày vào
  // nhãn khung để khỏi lẫn với khung cùng giờ của hôm nay. Người gọi gom đợt
  // (batches.js) truyền now = đầu ngày giao và chỉ đơn trong ngày đó nên nhãn
  // của đợt không đổi.
  if (new Date(t).toDateString() !== now.toDateString()) {
    const d = new Date(t);
    const wd = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][d.getDay()];
    return { key: start, label: `${range} · ${wd} ${d.getDate()}/${d.getMonth() + 1}` };
  }
  return { key: start, label: range };
}

// geo: Map orderId -> { lat, lng, zone } | null (không tìm thấy trên bản đồ)
// webOrdering: cài đặt website (để suy giờ cuối khung cho đơn web cũ chưa có
// deliverBy — xem deadlineOf trong lib/due)
export function planRoute(orders, geo, start, now = new Date(), slotMinutes = 30, webOrdering = null) {
  const slots = new Map();
  const byDeadline = (a, b) =>
    deadlineOf(a, webOrdering).localeCompare(deadlineOf(b, webOrdering)) || a.deliverAt.localeCompare(b.deliverAt);
  for (const o of [...orders].sort(byDeadline)) {
    const s = slotOf(o, now, slotMinutes, webOrdering);
    if (!slots.has(s.key)) slots.set(s.key, { label: s.label, overdue: s.key === -Infinity, orders: [] });
    slots.get(s.key).orders.push(o);
  }

  let pos = start;
  let index = 0;
  let totalKm = 0;
  const result = [];

  for (const slot of [...slots.entries()].sort(([a], [b]) => a - b).map(([, s]) => s)) {
    const located = slot.orders.filter((o) => geo.get(o.id));
    const unlocated = slot.orders.filter((o) => !geo.get(o.id));
    const stops = [];

    const visit = (o) => {
      const g = geo.get(o.id);
      const km = pos ? distanceKm(pos, g) : null;
      if (km != null) totalKm += km;
      stops.push({ order: o, geo: g, distanceKm: km, index: ++index });
      located.splice(located.indexOf(o), 1);
      pos = g;
    };
    // Chưa có điểm xuất phát: bắt đầu từ đơn có giờ giao sớm nhất
    const nearest = (list) =>
      pos ? list.reduce((best, o) => (distanceKm(pos, geo.get(o.id)) < distanceKm(pos, geo.get(best.id)) ? o : best)) : list[0];

    while (located.length) {
      const first = nearest(located);
      const zone = geo.get(first.id).zone;
      visit(first);
      // Giao hết các đơn cùng vùng (gần trước xa sau) rồi mới sang vùng khác
      let sameZone = zone ? located.filter((o) => geo.get(o.id).zone === zone) : [];
      while (sameZone.length) {
        visit(nearest(sameZone));
        sameZone = located.filter((o) => geo.get(o.id).zone === zone);
      }
    }
    for (const o of unlocated) stops.push({ order: o, geo: null, distanceKm: null, index: ++index });

    result.push({ label: slot.label, overdue: slot.overdue, stops });
  }
  return { slots: result, totalKm };
}

// ───────────── Xếp theo khu vực + khung giờ (bản tối ưu, 12/2026) ─────────────
// Albury–Wodonga là hai thành phố hai bên sông Murray, chạy qua lại cầu tốn rất nhiều
// km. Ý Paul 24/11: giao hết bên quán (Wodonga) trước, gần trước xa sau, rồi mới qua
// sông giao Albury – Lavington – Thurgoona; đơn bên kia sông sắp tới hạn thì chạy qua
// sớm cho kịp giờ.
//
// Bản đầu chỉ xét "kịp giờ" cho đơn BÊN KIA SÔNG hẹn trước 10:00; đơn bên quán xếp
// thuần theo điểm gần nhất, không nhìn giờ. Từ khi mỗi đơn giao giữ một khung 15 phút
// (PR #130) thì đơn nào cũng có hạn chót riêng, nên cách đó làm trễ đơn bên quán
// (backtest 1.080 chuyến mô phỏng: 8,5% đơn trễ quá 10 phút).
//
// Cách xếp bây giờ vẫn cùng nguyên tắc nhưng áp cho MỌI đơn: tìm thứ tự có
//     chi phí = phút lái xe + phạt trễ
// nhỏ nhất. Phạt trễ = LATE_FIXED + LATE_WEIGHT × L + L² / LATE_CURVE, với L = số
// phút trễ quá hạn chót (deadlineOf) + GRACE_MIN; số hạng L² để không dồn hết cái
// trễ vào một khách. Không đơn nào sắp trễ thì chi phí chỉ còn phút lái xe,
// và vì qua sông rất tốn km nên thứ tự tự ra "hết bên quán rồi mới qua sông, gần
// trước xa sau" như cũ — nhưng ngắn hơn, vì có thêm bước đảo đoạn / dời điểm
// (2-opt, or-opt) thay cho thuần "điểm gần nhất". Cùng bộ backtest: ít km hơn
// ~12%, đơn trễ quá 10 phút còn ~1,4%.
// Chạy lại backtest: npm run backtest:route
const GRACE_MIN = 10; // trễ dưới 10 phút so với hạn chót vẫn tính là kịp
const LATE_FIXED = 10; // mỗi đơn trễ: phạt cố định, quy ra phút lái xe
const LATE_WEIGHT = 3; // mỗi phút trễ thêm đáng 3 phút lái xe
const LATE_CURVE = 60; // + L²/60: trễ càng lâu phạt càng nặng (trễ 60 phút = +60)
// Trễ còn trong 10 phút dung sai vẫn "kịp", nhưng phạt nhẹ để hai thứ tự dài ngang
// nhau thì chọn thứ tự tới đúng hạn — không cố tình xài hết dung sai.
const SOFT_LATE_WEIGHT = 0.5;
const MAX_PASSES = 40;
// Chuyến rất dài (hiếm): giảm bớt phép thử để điện thoại không khựng (n = 32 ≈ 16 ms
// trên máy tính; n = 64 nếu thử đủ sẽ ~140 ms)
const BIG_RUN = 45;

const SIDE_NAME = { vic: 'Wodonga', nsw: 'Albury – Lavington' };

// Bên sông của một địa chỉ: 'vic' (Wodonga) | 'nsw' (Albury, Lavington, Thurgoona) | null
export function sideOf(address, g = null) {
  const z = matchZone(address ?? '', DEFAULT_ZONES);
  if (z) return z.id === 'wodonga' ? 'vic' : 'nsw';
  const text = `${address ?? ''} ${g?.zone ?? ''}`;
  const codes = text.match(/\b[23]\d{3}\b/g);
  if (codes) return codes[codes.length - 1][0] === '3' ? 'vic' : 'nsw';
  if (/\b(vic|victoria)\b/i.test(text)) return 'vic';
  if (/\b(nsw|new south wales)\b/i.test(text)) return 'nsw';
  // Không có chữ nào: đoán theo toạ độ (sông chảy ngang phía bắc Wodonga, ~vĩ độ -36.095)
  if (g && g.lng > 146.7 && g.lng < 147.2 && g.lat < -35.9 && g.lat > -36.3) return g.lat < -36.095 ? 'vic' : 'nsw';
  return null;
}

const legMinutes = (km) => (km * ROAD_FACTOR * 60) / AVG_SPEED_KMH;

// Tìm thứ tự đi qua n điểm có chi phí nhỏ nhất. Mọi mốc giờ tính bằng PHÚT so với
// `now` (now = 0). d0[i]: phút lái từ điểm xuất phát tới i (0 nếu chưa có điểm xuất
// phát); d[i*n+j]: phút lái i → j; dl[i]: hạn chót (Infinity = không hẹn giờ);
// t0 ≤ 0: lúc xe ở điểm xuất phát. inits: các thứ tự khởi đầu để cải thiện.
// Trả mảng chỉ số theo thứ tự giao. Kết quả tất định (không dùng ngẫu nhiên).
function bestSequence(n, d0, d, dl, t0, inits) {
  const cost = (seq, limit) => {
    let t = t0;
    let c = 0;
    let prev = -1;
    for (let k = 0; k < n; k += 1) {
      const i = seq[k];
      const leg = prev < 0 ? d0[i] : d[prev * n + i];
      c += leg;
      t += leg;
      // Xe không thể tới điểm đầu sớm hơn "bây giờ"
      if (prev < 0 && t < 0) t = 0;
      const over = t - dl[i];
      if (over > 0) {
        c += SOFT_LATE_WEIGHT * Math.min(over, GRACE_MIN);
        const late = over - GRACE_MIN;
        if (late > 0) c += LATE_FIXED + LATE_WEIGHT * late + (late * late) / LATE_CURVE;
      }
      if (c >= limit) return c;
      t += MINUTES_PER_STOP;
      prev = i;
    }
    return c;
  };
  const buf = new Array(n);
  const improve = (first) => {
    let seq = [...first];
    let best = cost(seq, Infinity);
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      let changed = false;
      // Dời một đoạn 1–3 điểm (giữ chiều hoặc đảo chiều) sang chỗ khác
      for (let len = 1; len <= (n > BIG_RUN ? 2 : 3) && len < n; len += 1) {
        for (let i = 0; i + len <= n; i += 1) {
          for (let j = 0; j <= n - len; j += 1) {
            if (j === i) continue;
            for (let rev = 0; rev < (len > 1 ? 2 : 1); rev += 1) {
              // buf = seq bỏ đoạn [i, i+len) rồi chèn đoạn đó vào vị trí j của phần còn lại
              let w = 0;
              let r = 0;
              for (let k = 0; k < n; k += 1) {
                if (k >= i && k < i + len) continue;
                if (r === j) for (let x = 0; x < len; x += 1) buf[w++] = seq[rev ? i + len - 1 - x : i + x];
                buf[w++] = seq[k];
                r += 1;
              }
              if (r === j) for (let x = 0; x < len; x += 1) buf[w++] = seq[rev ? i + len - 1 - x : i + x];
              const c = cost(buf, best);
              if (c < best - 1e-6) {
                seq = [...buf];
                best = c;
                changed = true;
              }
            }
          }
        }
      }
      // Đảo chiều một đoạn (2-opt)
      for (let i = 0; i < n - 1; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
          for (let k = 0; k < n; k += 1) buf[k] = k >= i && k <= j ? seq[i + j - k] : seq[k];
          const c = cost(buf, best);
          if (c < best - 1e-6) {
            seq = [...buf];
            best = c;
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    return { seq, best };
  };
  let top = null;
  for (const first of inits) {
    const r = improve(first);
    if (!top || r.best < top.best - 1e-6) top = r;
  }
  return top.seq;
}

// options: { homeSide: 'vic' | 'nsw' (bên có quán, mặc định Wodonga),
//            webOrdering: cài đặt website — hạn chót của đơn web cũ chưa có
//            deliverBy suy từ giờ cuối khung (deadlineOf, A5),
//            startAt: lúc xe ở điểm xuất phát (Date | ms). Mặc định = now. Truyền
//            mốc này (vd lúc bấm "Đã giao xong" điểm trước) để giờ dự kiến không
//            trôi dần trong lúc xe đang chạy giữa hai điểm }
// Đơn không hẹn giờ (thiếu deliverAt hoặc timeTbd) vẫn được xếp: không có hạn chót,
// chèn vào chỗ tiện đường nhất.
// Trả cùng dạng với planRoute: { slots: [{ label, overdue, stops }], totalKm }, mỗi
// điểm dừng có thêm eta (ms, giờ dự kiến tới; null nếu chưa có toạ độ), lateMin
// (số phút dự kiến trễ so với hạn chót; 0 = kịp; null = không hẹn giờ / chưa có toạ độ)
// và earlyMin (số phút dự kiến tới SỚM hơn giờ hẹn / đầu khung giao; 0 = không sớm;
// null như lateMin) — tới sớm không bị phạt khi xếp, chỉ để màn hình nhắc gọi khách;
// lateCount = số điểm dự kiến trễ quá GRACE_MIN phút.
export function planRouteByArea(orders, geo, start, now = new Date(), { homeSide = 'vic', webOrdering = null, startAt = null } = {}) {
  const nowMs = now.getTime();
  const sideCache = new Map(orders.map((o) => [o.id, sideOf(o.customer?.address, geo.get(o.id)) ?? homeSide]));
  const deadlineMs = (o) => (o.deliverAt && !o.timeTbd ? new Date(deadlineOf(o, webOrdering)).getTime() : Infinity);
  // Thứ tự gốc ổn định: hạn chót sớm trước, rồi theo id — để hai máy tính ra cùng kết quả
  const sorted = [...orders].sort((a, b) => deadlineMs(a) - deadlineMs(b) || String(a.id).localeCompare(String(b.id)));
  const pts = sorted.filter((o) => geo.get(o.id));
  const unlocated = sorted.filter((o) => !geo.get(o.id));
  const n = pts.length;

  let seq = [];
  let d0 = [];
  let d = [];
  if (n) {
    const g = pts.map((o) => geo.get(o.id));
    d0 = g.map((p) => (start ? legMinutes(distanceKm(start, p)) : 0));
    d = new Array(n * n);
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) d[i * n + j] = i === j ? 0 : legMinutes(distanceKm(g[i], g[j]));
    const dl = pts.map((o) => (deadlineMs(o) - nowMs) / 60000);
    const t0 = startAt == null ? 0 : Math.min(0, (new Date(startAt).getTime() - nowMs) / 60000);
    // Đi lần lượt, luôn chọn điểm gần nhất
    const nearest = (list, from) => {
      const left = [...list];
      const out = [];
      let p = from;
      while (left.length) {
        let b = 0;
        for (let k = 1; k < left.length; k += 1) {
          if ((p < 0 ? d0[left[k]] : d[p * n + left[k]]) < (p < 0 ? d0[left[b]] : d[p * n + left[b]])) b = k;
        }
        p = left[b];
        out.push(p);
        left.splice(b, 1);
      }
      return out;
    };
    const idx = pts.map((_, i) => i);
    const home = nearest(idx.filter((i) => sideCache.get(pts[i].id) === homeSide), -1);
    const away = nearest(idx.filter((i) => sideCache.get(pts[i].id) !== homeSide), home.length ? home[home.length - 1] : -1);
    // Ba điểm khởi đầu: (1) hết bên quán rồi qua sông — cách cũ; (2) hạn chót sớm
    // trước; (3) điểm gần nhất bất kể bên sông. Lấy kết quả tốt nhất sau cải thiện.
    const inits = [[...home, ...away], idx];
    if (n <= BIG_RUN) inits.push(nearest(idx, -1));
    seq = n === 1 ? [0] : bestSequence(n, d0, d, dl, t0, inits);
  }

  // Dựng điểm dừng + giờ dự kiến theo đúng công thức đã dùng để tối ưu
  const located = [];
  let t = startAt == null ? nowMs : Math.min(nowMs, new Date(startAt).getTime());
  let totalKm = 0;
  let lateCount = 0;
  let prev = -1;
  for (const i of seq) {
    const o = pts[i];
    const g = geo.get(o.id);
    const km = prev < 0 ? (start ? distanceKm(start, g) : null) : distanceKm(geo.get(pts[prev].id), g);
    if (km != null) {
      totalKm += km;
      t += legMinutes(km) * 60000;
    }
    if (prev < 0 && t < nowMs) t = nowMs;
    const dlMs = deadlineMs(o);
    const lateMin = dlMs === Infinity ? null : Math.max(0, Math.round((t - dlMs) / 60000));
    if (lateMin != null && lateMin > GRACE_MIN) lateCount += 1;
    const earlyMin = dlMs === Infinity ? null : Math.max(0, Math.round((new Date(o.deliverAt).getTime() - t) / 60000));
    located.push({ order: o, geo: g, km, eta: t, lateMin, earlyMin, side: sideCache.get(o.id) });
    t += MINUTES_PER_STOP * 60000;
    prev = i;
  }

  // Chia phần theo bên sông: mỗi lần đổi bên là một phần mới
  const sections = [];
  for (const st of located) {
    const last = sections[sections.length - 1];
    if (last && last.side === st.side) last.items.push(st);
    else sections.push({ side: st.side, items: [st] });
  }
  // Đơn chưa có toạ độ: nằm cuối phần sau cùng của đúng bên sông (chưa có phần nào thì mở phần mới)
  for (const o of unlocated) {
    const side = sideCache.get(o.id);
    const item = { order: o, geo: null, km: null, eta: null, lateMin: null, earlyMin: null, side };
    const host = [...sections].reverse().find((s) => s.side === side);
    if (host) host.items.push(item);
    else sections.push({ side, items: [item] });
  }
  // Nhãn: bên quán "Bên Wodonga", bên kia sông "Albury – Lavington". Qua sông rồi
  // còn phải quay về bên quán = chuyến qua sớm cho kịp giờ → tô đỏ như "đơn gấp" cũ.
  // Một bên xuất hiện nhiều lần thì đánh số để nhãn không trùng (nhãn là key của React).
  const seen = { [homeSide]: 0 };
  const awaySide = homeSide === 'vic' ? 'nsw' : 'vic';
  seen[awaySide] = 0;
  const lastHome = sections.map((s) => s.side).lastIndexOf(homeSide);
  let index = 0;
  const slots = sections.map((s, k) => {
    seen[s.side] += 1;
    const early = s.side !== homeSide && k < lastHome;
    let label = s.side === homeSide ? `Bên ${SIDE_NAME[homeSide]}` : SIDE_NAME[awaySide];
    if (early) label += ' – qua sớm cho kịp giờ';
    else if (seen[s.side] === 2) label += ' (tiếp)';
    if (seen[s.side] > 2 || (early && seen[s.side] > 1)) label += ` (lần ${seen[s.side]})`;
    return {
      label,
      overdue: early,
      stops: s.items.map((it) => ({ order: it.order, geo: it.geo, distanceKm: it.km, index: ++index, eta: it.eta, lateMin: it.lateMin, earlyMin: it.earlyMin })),
    };
  });
  return { slots, totalKm, lateCount };
}

// Ước tính thời gian giao xong cả chuyến: đường thật ≈ 1,4 × đường chim bay, chạy trung bình 40 km/h
// trong khu Albury–Wodonga, cộng ~4 phút mỗi điểm (đỗ xe, gọi khách, đưa hàng, thu tiền).
export const ROAD_FACTOR = 1.4;
export const AVG_SPEED_KMH = 40;
export const MINUTES_PER_STOP = 4;
export function estimateRunMinutes(totalKm, stops) {
  const drive = ((totalKm * ROAD_FACTOR) / AVG_SPEED_KMH) * 60;
  return { drive: Math.round(drive), stopsTime: stops * MINUTES_PER_STOP, total: Math.round(drive + stops * MINUTES_PER_STOP) };
}
export const formatMinutes = (m) => (m >= 60 ? `${Math.floor(m / 60)} giờ ${String(m % 60).padStart(2, '0')} phút` : `${m} phút`);
