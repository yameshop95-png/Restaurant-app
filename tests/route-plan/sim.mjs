// Mô phỏng một chuyến giao: xe chạy theo thứ tự app đưa ra, đo trễ / km / số lần qua sông.
// Dùng đúng công thức ước tính của app (đường thật = chim bay × ROAD_FACTOR, AVG_SPEED_KMH,
// MINUTES_PER_STOP mỗi điểm).
import { distanceKm } from '../../src/lib/geo';
import { deadlineOf } from '../../src/lib/due';
import { ROAD_FACTOR, AVG_SPEED_KMH, MINUTES_PER_STOP } from '../../src/lib/route';

const leg = (km) => (km * ROAD_FACTOR * 60) / AVG_SPEED_KMH; // phút

// planner(orders, geo, start, now, startAt) -> [order, ...] theo thứ tự giao
// mode:
//   'static' — đi đúng kế hoạch lúc xuất phát;
//   'stale'  — sau mỗi điểm app tính lại nhưng vẫn từ điểm xuất phát CŨ (cách màn Đơn ship
//              chạy trước 12/2026 nếu shipper không bấm lại nút GPS);
//   'fresh'  — sau mỗi điểm app tính lại từ điểm vừa giao (cách chạy bây giờ).
export function simulate(planner, { orders, geo }, shop, depart, mode = 'static') {
  let pos = shop;
  let t = depart.getTime();
  let left = [...orders];
  const fixed = mode === 'static' ? planner(left, geo, shop, new Date(t), null) : null;
  const visits = [];
  let km = 0;
  let crossings = 0;
  let side = 'vic';
  while (left.length) {
    const next = mode === 'static' ? fixed.shift() : planner(left, geo, mode === 'stale' ? shop : pos, new Date(t), null)[0];
    const g = geo.get(next.id);
    const d = distanceKm(pos, g);
    km += d;
    t += leg(d) * 60000;
    if (next._side !== side) {
      crossings += 1;
      side = next._side;
    }
    const dl = new Date(deadlineOf(next, null)).getTime();
    visits.push({ id: next.id, at: t, late: Math.max(0, (t - dl) / 60000), early: Math.max(0, (new Date(next.deliverAt).getTime() - t) / 60000) });
    t += MINUTES_PER_STOP * 60000;
    pos = g;
    left = left.filter((o) => o.id !== next.id);
  }
  const lates = visits.map((v) => v.late);
  return {
    visits,
    km: km * ROAD_FACTOR,
    crossings,
    finishMin: (t - depart.getTime()) / 60000,
    late10: lates.filter((x) => x > 10).length,
    late30: lates.filter((x) => x > 30).length,
    lateSum: lates.reduce((a, b) => a + Math.max(0, b - 10), 0), // phút trễ vượt 10 phút dung sai
    lateMax: Math.max(0, ...lates),
    early30: visits.filter((v) => v.early > 30).length,
  };
}

// Chạy một loạt chuyến, cộng dồn. scenarios: [{ n, awayShare, slotBias, manualShare }]
export function runBacktest({ planners, makeDay, shop, day, depart, scenarios, runs, mode, seedBase = 5000 }) {
  const agg = {};
  const perTrip = [];
  for (const sc of scenarios) {
    for (let i = 0; i < runs; i += 1) {
      const seed = seedBase + i * 7 + sc.n * 131 + Math.round(sc.awayShare * 10) * 17 + (sc.slotBias === 'late' ? 5 : 0);
      const world = makeDay(seed, day, sc);
      const row = {};
      for (const [name, pl] of Object.entries(planners)) {
        const r = simulate(pl, world, shop, depart, mode);
        row[name] = r;
        const a = (agg[name] ??= { trips: 0, orders: 0, km: 0, crossings: 0, late10: 0, late30: 0, lateSum: 0, lateMax: 0, finish: 0, early30: 0 });
        a.trips += 1;
        a.orders += sc.n;
        a.km += r.km;
        a.crossings += r.crossings;
        a.late10 += r.late10;
        a.late30 += r.late30;
        a.lateSum += r.lateSum;
        a.lateMax = Math.max(a.lateMax, r.lateMax);
        a.finish += r.finishMin;
        a.early30 += r.early30;
      }
      perTrip.push(row);
    }
  }
  return { agg, perTrip };
}

export function printTable(title, agg) {
  console.log(`\n${title}`);
  console.log('cách xếp               | km/chuyến | qua sông | % đơn trễ >10p | % trễ >30p | phút trễ/chuyến | trễ nặng nhất | giao xong sau');
  for (const [k, a] of Object.entries(agg)) {
    console.log(
      `${k.padEnd(22)} | ${(a.km / a.trips).toFixed(1).padStart(9)} | ${(a.crossings / a.trips).toFixed(1).padStart(8)} | ${((100 * a.late10) / a.orders).toFixed(1).padStart(13)}% | ${((100 * a.late30) / a.orders).toFixed(1).padStart(9)}% | ${(a.lateSum / a.trips).toFixed(1).padStart(15)} | ${`${a.lateMax.toFixed(0)} phút`.padStart(13)} | ${(a.finish / a.trips).toFixed(0)} phút`,
    );
  }
}
