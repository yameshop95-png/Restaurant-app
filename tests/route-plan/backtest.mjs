// Backtest cách xếp lộ trình giao: bản CŨ (đóng băng ở legacy-route.mjs) so với bản
// đang chạy trong app (src/lib/route.js), trên cùng bộ chuyến mô phỏng.
// Chạy: npm run backtest:route (run.mjs đặt TZ=Australia/Melbourne cho process này)
import { makeDay, SHOP } from './world.mjs';
import { runBacktest, printTable } from './sim.mjs';
import { PLANNERS, OLD, NEW, DAY, DEPART, scenariosOf } from './planners.mjs';

const RUNS = 60;
const common = { planners: PLANNERS, makeDay, shop: SHOP, day: DAY, depart: DEPART, runs: RUNS };
console.log('Backtest lộ trình giao — Albury–Wodonga, đơn web giữ khung 15 phút trong 08:00–12:00,');
console.log('xe rời quán 07:50, 40 km/h, đường thật = chim bay × 1,4, mỗi điểm 4 phút.');

const normal = scenariosOf([8, 12, 16]);
const a = runBacktest({ ...common, scenarios: normal, mode: 'static' });
printTable(`A. Chuyến thường (8–16 đơn) · ${normal.length * RUNS} chuyến · đi đúng kế hoạch lúc xuất phát`, a.agg);

const b = runBacktest({ ...common, scenarios: normal, mode: 'stale' });
printTable('B. Cùng các chuyến đó · app tính lại sau mỗi điểm từ điểm xuất phát CŨ (lỗi trước đây)', b.agg);

const c = runBacktest({ ...common, scenarios: normal, mode: 'fresh' });
printTable('C. Cùng các chuyến đó · app tính lại sau mỗi điểm từ ĐIỂM VỪA GIAO (cách chạy bây giờ)', c.agg);

const busy = scenariosOf([24, 32]);
const d = runBacktest({ ...common, scenarios: busy, mode: 'fresh' });
printTable(`D. Tuần bận (24–32 đơn một chuyến, gần nửa là đơn tay hẹn giờ) · ${busy.length * RUNS} chuyến`, d.agg);

let lessLate = 0; let moreLate = 0; let lessKm = 0; let moreKm = 0;
for (const row of a.perTrip) {
  const o = row[OLD]; const n = row[NEW];
  if (n.lateSum < o.lateSum - 0.5) lessLate += 1;
  else if (n.lateSum > o.lateSum + 0.5) moreLate += 1;
  else if (n.km < o.km - 0.1) lessKm += 1;
  else if (n.km > o.km + 0.1) moreKm += 1;
}
console.log(`\nSo từng chuyến ở bảng A (${a.perTrip.length} chuyến), bản mới so với "${OLD}":`);
console.log(`  ít phút trễ hơn: ${lessLate} · nhiều phút trễ hơn: ${moreLate} · trễ ngang nhau mà ít km hơn: ${lessKm} · trễ ngang nhau mà nhiều km hơn: ${moreKm}`);
