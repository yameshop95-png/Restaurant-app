import { planRoute as legacyTime, planRouteByArea as legacyArea } from './legacy-route.mjs';
import { planRouteByArea } from '../../src/lib/route';

const flat = (plan) => plan.slots.flatMap((s) => s.stops.map((x) => x.order));
export const PLANNERS = {
  'cũ: theo khu vực': (o, g, s, now) => flat(legacyArea(o, g, s, now, { homeSide: 'vic' })),
  'cũ: theo giờ hẹn': (o, g, s, now) => flat(legacyTime(o, g, s, now, 30)),
  'MỚI (khu vực + giờ)': (o, g, s, now, startAt) => flat(planRouteByArea(o, g, s, now, { homeSide: 'vic', startAt })),
};
export const OLD = 'cũ: theo khu vực';
export const NEW = 'MỚI (khu vực + giờ)';
// Thứ Bảy 19/12/2026, xe rời quán 07:50 (10 phút trước khung giao đầu tiên 08:00)
export const DAY = new Date(2026, 11, 19);
export const DEPART = new Date(2026, 11, 19, 7, 50);
export const scenariosOf = (sizes) => {
  const out = [];
  for (const n of sizes) for (const awayShare of [0.3, 0.5, 0.7]) for (const slotBias of ['uniform', 'late']) out.push({ n, awayShare, slotBias, manualShare: n > 16 ? 0.45 : 0.15 });
  return out;
};
