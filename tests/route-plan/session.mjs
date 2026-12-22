// Test lõi xếp lộ trình giao (src/lib/route.js: planRouteByArea bản tối ưu 12/2026)
// và mốc điểm xuất phát (src/lib/routeStart.js). Chạy: npm run test:routeplan
import fs from 'node:fs';
import path from 'node:path';
import { planRouteByArea, ROAD_FACTOR, AVG_SPEED_KMH, MINUTES_PER_STOP } from '../../src/lib/route';
import { directionsUrl, distanceKm } from '../../src/lib/geo';
import { ANCHOR_MAX_AGE_MS, gpsAnchor, liveAnchor, loadAnchor, resolveStart, stopAnchor } from '../../src/lib/routeStart';
import { makeDay, rng, SHOP } from './world.mjs';
import { runBacktest } from './sim.mjs';
import { PLANNERS, OLD, NEW, DAY, DEPART, scenariosOf } from './planners.mjs';

let passed = 0;
let failed = 0;
const check = (label, cond) => {
  console.log(`  ${cond ? '✓' : '✗'} ${label}`);
  if (cond) passed += 1;
  else failed += 1;
};
const ids = (plan) => plan.slots.flatMap((s) => s.stops.map((x) => x.order.id));
const stopsOf = (plan) => plan.slots.flatMap((s) => s.stops);
const at = (h, m = 0) => new Date(2026, 11, 19, h, m).toISOString(); // thứ Bảy 19/12/2026
const legMin = (a, b) => (distanceKm(a, b) * ROAD_FACTOR * 60) / AVG_SPEED_KMH;

// ───── 1. Tính đúng đắn cơ bản trên 300 bộ đơn ngẫu nhiên ─────
console.log('\n1. Không sót, không lặp, tất định');
{
  let okPerm = true; let okIndex = true; let okStable = true; let okKm = true; let okEta = true; let okLabel = true;
  for (let seed = 1; seed <= 300; seed += 1) {
    const r = rng(seed);
    const n = 1 + Math.floor(r() * 24);
    const world = makeDay(seed * 13, DAY, { n, awayShare: r(), manualShare: 0.3 });
    // vài đơn chưa có toạ độ, vài đơn chưa hẹn giờ
    for (const o of world.orders) {
      if (r() < 0.1) world.geo.set(o.id, null);
      if (r() < 0.1) o.timeTbd = true;
      else if (r() < 0.05) delete o.deliverAt;
    }
    const plan = planRouteByArea(world.orders, world.geo, SHOP, DEPART, { homeSide: 'vic' });
    const got = ids(plan);
    if (got.length !== n || new Set(got).size !== n) okPerm = false;
    if (stopsOf(plan).map((s) => s.index).join() !== got.map((_, i) => i + 1).join()) okIndex = false;
    const shuffled = [...world.orders].sort((a, b) => (a.id < b.id ? 1 : -1));
    if (ids(planRouteByArea(shuffled, world.geo, SHOP, DEPART, { homeSide: 'vic' })).join() !== got.join()) okStable = false;
    const sumKm = stopsOf(plan).reduce((s, x) => s + (x.distanceKm ?? 0), 0);
    if (Math.abs(sumKm - plan.totalKm) > 1e-6 || !Number.isFinite(plan.totalKm)) okKm = false;
    let prevEta = DEPART.getTime();
    for (const s of stopsOf(plan)) {
      if (!s.geo) { if (s.eta !== null || s.lateMin !== null) okEta = false; continue; }
      if (!(s.eta >= prevEta)) okEta = false;
      prevEta = s.eta;
      const timed = s.order.deliverAt && !s.order.timeTbd;
      if (timed ? typeof s.lateMin !== 'number' : s.lateMin !== null) okEta = false;
    }
    const labels = plan.slots.map((s) => s.label);
    if (new Set(labels).size !== labels.length || plan.slots.some((s) => !s.stops.length)) okLabel = false;
  }
  check('mọi đơn có mặt đúng một lần (kể cả đơn chưa có toạ độ / chưa hẹn giờ)', okPerm);
  check('số thứ tự điểm dừng chạy liên tục 1..n', okIndex);
  check('đảo thứ tự danh sách đơn đầu vào vẫn ra cùng lộ trình (hai máy khớp nhau)', okStable);
  check('totalKm = tổng km các chặng', okKm);
  check('giờ dự kiến tăng dần; lateMin là số với đơn có hẹn giờ, null với đơn không hẹn', okEta);
  check('nhãn các phần không trùng nhau, không phần nào rỗng', okLabel);
  check('không có đơn nào: trả lộ trình rỗng', planRouteByArea([], new Map(), SHOP, DEPART).slots.length === 0);
}

// ───── 2. Kịp giờ trước, ít km sau ─────
console.log('\n2. Kịp giờ trước, ít km sau');
const P = {
  near1: { lat: -36.1225, lng: 146.889, a: '1 A St, Wodonga VIC 3690' },
  near2: { lat: -36.1235, lng: 146.892, a: '2 B St, Wodonga VIC 3690' },
  near3: { lat: -36.1205, lng: 146.884, a: '3 C St, Wodonga VIC 3690' },
  far: { lat: -36.19, lng: 146.955, a: '9 Z Rd, Baranduda VIC 3691' }, // ~10 km từ quán
  alb1: { lat: -36.0808, lng: 146.9162, a: '4 D St, Albury NSW 2640' },
  alb2: { lat: -36.078, lng: 146.92, a: '5 E St, Albury NSW 2640' },
  lav: { lat: -36.04, lng: 146.94, a: '6 F St, Lavington NSW 2641' },
};
const mk = (id, h, m, extra = {}) => ({ id, number: id, type: 'delivery', status: 'delivering', deliverAt: at(h, m), customer: { name: id, address: P[id].a }, items: [], ...extra });
const web = (id, h, m) => mk(id, h, m, { source: 'web', deliverBy: at(h, m + 15) });
const geoOf = (orders) => new Map(orders.map((o) => [o.id, P[o.id]]));
const now750 = new Date(2026, 11, 19, 7, 50);
{
  // Không đơn nào gấp: hết bên quán rồi mới qua sông, một lần qua sông
  const calm = [web('alb1', 11, 0), web('near1', 11, 15), web('lav', 11, 30), web('near2', 10, 45), web('alb2', 11, 45), web('near3', 10, 30)];
  const plan = planRouteByArea(calm, geoOf(calm), SHOP, now750);
  const sides = ids(plan).map((id) => (id.startsWith('near') ? 'V' : 'N')).join('');
  check('không đơn nào sắp trễ: giao hết bên Wodonga rồi mới qua sông (VVVNNN)', sides === 'VVVNNN');
  check('nhãn hai phần: "Bên Wodonga" rồi "Albury – Lavington", không tô đỏ', plan.slots.map((s) => s.label).join('|') === 'Bên Wodonga|Albury – Lavington' && plan.slots.every((s) => !s.overdue));
  check('không điểm nào dự kiến trễ (lateCount = 0)', plan.lateCount === 0 && stopsOf(plan).every((s) => s.lateMin === 0));

  // Đơn BÊN QUÁN ở xa có khung 08:00–08:15: bản cũ để cuối (gần trước xa sau) → trễ;
  // bản mới đưa lên cho kịp giờ
  const tight = [web('far', 8, 0), web('near1', 10, 0), web('near2', 10, 15), web('near3', 10, 30), web('alb1', 11, 0), web('lav', 11, 15)];
  const p2 = planRouteByArea(tight, geoOf(tight), SHOP, now750);
  const farStop = stopsOf(p2).find((s) => s.order.id === 'far');
  check('đơn bên quán ở xa, khung 08:00–08:15: tới kịp (trễ ≤ 10 phút)', farStop.lateMin <= 10 && p2.lateCount === 0);
  check('…và các đơn Albury vẫn nằm sau cùng (không qua sông thừa)', ids(p2).slice(-2).every((id) => id === 'alb1' || id === 'lav'));

  // Đơn bên kia sông sắp tới hạn: qua sông sớm rồi quay về bên quán → phần đỏ "qua sớm"
  const urgent = [mk('alb1', 8, 20), web('near1', 9, 30), web('near2', 9, 45), web('near3', 10, 0), web('far', 10, 30), web('lav', 11, 30)];
  const p3 = planRouteByArea(urgent, geoOf(urgent), SHOP, now750);
  const albStop = stopsOf(p3).find((s) => s.order.id === 'alb1');
  check('đơn Albury hẹn 08:20: tới kịp giờ', albStop.lateMin <= 10);
  check('…nằm trong phần tô đỏ "qua sớm cho kịp giờ"', p3.slots.some((s) => s.overdue && s.label.includes('qua sớm cho kịp giờ') && s.stops.some((x) => x.order.id === 'alb1')));
  // Đã qua sông cho đơn gấp thì giao luôn điểm Lavington tiện đường bên đó (hạn chót
  // còn xa, giao sớm không tính trễ) rồi mới về — bản cũ quay về bên quán rồi lại qua
  // sông lần nữa cho Lavington (50,2 km so với 39,5 km).
  const sides3 = ids(p3).map((id) => (id === 'alb1' || id === 'lav' ? 'N' : 'V')).join('');
  check('…đã qua sông thì giao luôn Lavington, chỉ qua sông 2 lần (VVVNNV)', sides3 === 'VVVNNV');
  check('…cả chuyến không điểm nào dự kiến trễ', p3.lateCount === 0);

  // Không kịp nổi (xuất phát muộn): vẫn trả đủ điểm, báo số điểm dự kiến trễ
  const late = planRouteByArea(tight, geoOf(tight), SHOP, new Date(2026, 11, 19, 11, 20));
  check('xuất phát quá muộn: vẫn đủ 6 điểm và lateCount > 0', ids(late).length === 6 && late.lateCount > 0);
}

// ───── 3. Đơn chưa hẹn giờ, đơn chưa có toạ độ ─────
console.log('\n3. Đơn chưa hẹn giờ / chưa có toạ độ');
{
  // near2 chưa hẹn giờ (timeTbd), nằm ngay cạnh near1: phải được ghé tiện đường, không dồn cuối
  const list = [web('near1', 9, 0), mk('near2', 23, 0, { timeTbd: true }), web('alb1', 11, 0), web('lav', 11, 15)];
  const plan = planRouteByArea(list, geoOf(list), SHOP, now750);
  check('đơn chưa hẹn giờ ở bên quán được giao trước khi qua sông', ids(plan).indexOf('near2') < ids(plan).indexOf('alb1'));
  check('đơn chưa hẹn giờ không bao giờ bị tính trễ (lateMin = null)', stopsOf(plan).find((s) => s.order.id === 'near2').lateMin === null);
  // Đơn Lavington chưa có toạ độ: nằm cuối phần bên kia sông
  const g = geoOf(list);
  g.set('lav', null);
  const p2 = planRouteByArea(list, g, SHOP, now750);
  const last = p2.slots.at(-1);
  check('đơn chưa có toạ độ: vẫn hiện, cuối phần Albury – Lavington', last.label.startsWith('Albury') && last.stops.at(-1).order.id === 'lav' && last.stops.at(-1).geo === null);
  // Chỉ có đơn chưa toạ độ ở bên kia sông: mở phần riêng cho bên đó
  const only = [web('near1', 9, 0), web('lav', 11, 15)];
  const g2 = geoOf(only);
  g2.set('lav', null);
  const p3 = planRouteByArea(only, g2, SHOP, now750);
  check('bên kia sông chỉ có đơn chưa toạ độ: vẫn có phần "Albury – Lavington"', p3.slots.length === 2 && p3.slots[1].label === 'Albury – Lavington');
}

// ───── 4. Giờ dự kiến và mốc xuất phát ─────
console.log('\n4. Giờ dự kiến tới + mốc xuất phát');
{
  const list = [web('near1', 9, 0), web('alb1', 11, 0)];
  const now = new Date(2026, 11, 19, 8, 0);
  const plan = planRouteByArea(list, geoOf(list), SHOP, now);
  const [s1, s2] = stopsOf(plan);
  check('giờ tới điểm 1 = bây giờ + phút lái từ điểm xuất phát', Math.abs(s1.eta - (now.getTime() + legMin(SHOP, P.near1) * 60000)) < 1000);
  check('giờ tới điểm 2 = giờ tới điểm 1 + 4 phút dừng + phút lái', Math.abs(s2.eta - (s1.eta + (MINUTES_PER_STOP + legMin(P.near1, P.alb1)) * 60000)) < 1000);
  // Xe rời điểm xuất phát (Albury) 3 phút trước, chặng tới near1 dài hơn 3 phút:
  // giờ tới tính từ lúc rời điểm, không trôi theo "bây giờ"
  const startAt = now.getTime() - 3 * 60000;
  const p2 = planRouteByArea([web('near1', 9, 0)], geoOf(list), P.alb1, now, { startAt });
  check('có startAt: giờ tới tính từ lúc xe rời điểm trước (không trôi dần khi đang chạy)', Math.abs(stopsOf(p2)[0].eta - (startAt + legMin(P.alb1, P.near1) * 60000)) < 1000);
  const p3 = planRouteByArea([web('near1', 9, 0)], geoOf(list), P.near1, now, { startAt: now.getTime() - 40 * 60000 });
  check('startAt đã lâu: giờ tới không bao giờ sớm hơn bây giờ', stopsOf(p3)[0].eta === now.getTime());
  const p4 = planRouteByArea(list, geoOf(list), null, now);
  check('chưa có điểm xuất phát: vẫn xếp được, chặng đầu không tính km', stopsOf(p4)[0].distanceKm === null && ids(p4).length === 2);

  const nowMs = now.getTime();
  const shop = { lat: SHOP.lat, lng: SHOP.lng, label: 'Quán: 1 High St' };
  const gps = gpsAnchor({ lat: -36.1, lng: 146.9 }, nowMs - 5 * 60000);
  check('resolveStart: mốc GPS còn mới được dùng', resolveStart(gps, shop, nowMs) === gps);
  const stop = stopAnchor({ number: 12, customer: { name: 'Lan' } }, P.alb1, nowMs - 60000);
  check('stopAnchor: nhãn "điểm vừa giao #12 · Lan", loại stop', stop.kind === 'stop' && stop.label === 'điểm vừa giao #12 · Lan' && resolveStart(stop, shop, nowMs).lat === P.alb1.lat);
  check('stopAnchor: điểm không có toạ độ → không tạo mốc', stopAnchor({ number: 1 }, null) === null);
  const old = gpsAnchor({ lat: -36.1, lng: 146.9 }, nowMs - ANCHOR_MAX_AGE_MS - 1000);
  const fallback = resolveStart(old, shop, nowMs);
  check('mốc cũ quá 90 phút: bỏ, quay về điểm quán (at = null)', liveAnchor(old, nowMs) === null && fallback.kind === 'shop' && fallback.at === null && fallback.lat === SHOP.lat);
  check('không mốc, không biết điểm quán: null', resolveStart(null, null, nowMs) === null);
  check('mốc hỏng (thiếu toạ độ / giờ ở tương lai xa): bỏ', liveAnchor({ lat: 'x', lng: 1, at: nowMs }, nowMs) === null && liveAnchor({ ...gps, at: nowMs + 10 * 60000 }, nowMs) === null);
  // Đồng hồ màn hình chỉ nhảy 30 giây/lần: mốc vừa bấm "mới hơn bây giờ" 20 giây vẫn phải dùng được
  check('mốc vừa bấm, mới hơn đồng hồ màn hình 20 giây: vẫn dùng', liveAnchor({ ...gps, at: nowMs + 20000 }, nowMs) !== null);
  check('loadAnchor: có điểm quán → mốc shop; chưa biết điểm quán → null', loadAnchor(shop, nowMs).kind === 'shop' && loadAnchor(null) === null);
}

// ───── 5. Backtest rút gọn: bản mới không được kém bản cũ ─────
console.log('\n5. Backtest rút gọn (216 chuyến 8–16 đơn)');
{
  const { agg, perTrip } = runBacktest({ planners: PLANNERS, makeDay, shop: SHOP, day: DAY, depart: DEPART, scenarios: scenariosOf([8, 12, 16]), runs: 12, mode: 'fresh' });
  const o = agg[OLD];
  const n = agg[NEW];
  console.log(`    cũ: ${(o.km / o.trips).toFixed(1)} km/chuyến, ${((100 * o.late10) / o.orders).toFixed(1)}% đơn trễ >10p · mới: ${(n.km / n.trips).toFixed(1)} km/chuyến, ${((100 * n.late10) / n.orders).toFixed(1)}% đơn trễ >10p`);
  check('ít km hơn cách xếp cũ', n.km < o.km);
  check('số đơn trễ quá 10 phút giảm ít nhất một nửa', n.late10 <= o.late10 / 2);
  check('tổng phút trễ giảm ít nhất một nửa', n.lateSum <= o.lateSum / 2);
  const worse = perTrip.filter((r) => r[NEW].lateSum > r[OLD].lateSum + 0.5).length;
  check(`chuyến bị trễ nhiều hơn bản cũ: tối đa 2% (thực tế ${worse}/${perTrip.length})`, worse <= perTrip.length * 0.02);
}

// ───── 6. Tốc độ ─────
console.log('\n6. Tốc độ');
{
  const w = makeDay(77, DAY, { n: 32, awayShare: 0.5, manualShare: 0.45 });
  const t = performance.now();
  for (let k = 0; k < 5; k += 1) planRouteByArea(w.orders, w.geo, SHOP, DEPART);
  const ms = (performance.now() - t) / 5;
  console.log(`    32 điểm: ${ms.toFixed(1)} ms/lần xếp`);
  check('xếp 32 điểm dưới 150 ms', ms < 150);
  const big = makeDay(78, DAY, { n: 70, awayShare: 0.5, manualShare: 0.8 });
  const t2 = performance.now();
  const plan = planRouteByArea(big.orders, big.geo, SHOP, DEPART);
  console.log(`    70 điểm: ${(performance.now() - t2).toFixed(0)} ms`);
  check('xếp 70 điểm dưới 1 giây, đủ 70 điểm', performance.now() - t2 < 1000 && ids(plan).length === 70);
}

// ───── 7. Khoá nguồn: màn Đơn ship và Báo cáo dùng đúng cơ chế ─────
console.log('\n7. Khoá nguồn');
{
  const read = (p) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
  const rp = read('src/components/RoutePlanner.jsx');
  check('RoutePlanner: điểm xuất phát lấy từ resolveStart (mốc gần nhất / điểm quán)', rp.includes('resolveStart(anchor, shop, now.getTime())'));
  check('RoutePlanner: bấm "Đã giao xong" ghi mốc điểm vừa giao', /onSetStatus\(order\.id, 'shipped'\);\s*markAtStop\(order, g\);/.test(rp));
  check('RoutePlanner: bấm "Giao không được" cũng ghi mốc', /onSetStatus\(order\.id, 'failed'\);\s*markAtStop\(order, g\);/.test(rp));
  check('RoutePlanner: bấm "Đã mang đi" ghi mốc ở quán', (rp.match(/markLoaded\(\);/g) ?? []).length === 2);
  check('RoutePlanner: lộ trình khu vực nhận cả đơn chưa hẹn giờ + startAt', rp.includes("planRouteByArea(active, geo, start, now, { homeSide, webOrdering, startAt: start?.at ?? null })"));
  check('RoutePlanner: hiện giờ dự kiến tới và cảnh báo trễ', rp.includes('data-eta={order.id}') && rp.includes('data-route-late={plan.lateCount}'));
  // Paul 22/12: bấm vào đơn nào chỉ mở riêng địa chỉ của đơn đó; cả lộ trình chỉ MỘT nút
  check('RoutePlanner: nút chỉ đường của từng đơn chỉ có đích là điểm đó (không gắn điểm trước / điểm khác)', rp.includes('href={directionsUrl(null, [g], mapsApp)}') && !rp.includes('legOrigin'));
  check('RoutePlanner: mỗi đơn đúng một nút chỉ đường', (rp.match(/data-stop-directions=/g) ?? []).length === 1);
  check('RoutePlanner: cả lộ trình một nút, theo ứng dụng bản đồ ở Cài đặt', (rp.match(/directionsUrl\(seg\.origin, seg\.points, /g) ?? []).length === 1 && rp.includes('directionsUrl(seg.origin, seg.points, mapsApp)') && !rp.includes('hoặc mở'));
  {
    const one = new URL(directionsUrl(null, [P.alb1], 'apple'));
    const g1 = new URL(directionsUrl(null, [P.alb1], 'google'));
    check('link chỉ đường một đơn (Apple): chỉ có destination, không source / waypoint', one.searchParams.get('destination') === `${P.alb1.lat},${P.alb1.lng}` && !one.searchParams.has('source') && !one.searchParams.has('waypoint'));
    check('link chỉ đường một đơn (Google): chỉ có destination, không origin / waypoints', g1.searchParams.get('destination') === `${P.alb1.lat},${P.alb1.lng}` && !g1.searchParams.has('origin') && !g1.searchParams.has('waypoints'));
  }
  const ops = read('src/lib/opsReport.js');
  check('opsReport: đợt cũ xếp từ giờ xuất phát danh nghĩa, không phải "bây giờ"', ops.includes('Math.min(...timed) - 10 * 60000') && ops.includes('runPlan(runOrders, geo, start, now, homeSide, webOrdering)'));
}

console.log(`\nKẾT QUẢ: ${passed} đạt, ${failed} trượt`);
if (failed > 0) process.exit(1);
