// Thế giới mô phỏng cho backtest lộ trình: khu Albury–Wodonga với toạ độ thật (xấp xỉ
// tâm từng khu), đơn sinh ngẫu nhiên có hạt giống (chạy lại ra đúng cùng bộ đơn).
// Đơn web giữ một khung 15 phút riêng (deliverAt = đầu khung, deliverBy = cuối khung);
// đơn tay hẹn một giờ cụ thể (không có deliverBy).
export const SHOP = { lat: -36.1214, lng: 146.8885 };
export const PLACES = [
  { name: 'Wodonga', st: 'VIC', pc: '3690', lat: -36.1214, lng: 146.8885, r: 1.5, w: 5, side: 'vic' },
  { name: 'West Wodonga', st: 'VIC', pc: '3690', lat: -36.1235, lng: 146.856, r: 1.2, w: 3, side: 'vic' },
  { name: 'Killara', st: 'VIC', pc: '3691', lat: -36.135, lng: 146.945, r: 1.0, w: 1, side: 'vic' },
  { name: 'Baranduda', st: 'VIC', pc: '3691', lat: -36.19, lng: 146.955, r: 0.8, w: 0.5, side: 'vic' },
  { name: 'Albury', st: 'NSW', pc: '2640', lat: -36.0808, lng: 146.9162, r: 1.2, w: 3, side: 'nsw' },
  { name: 'East Albury', st: 'NSW', pc: '2640', lat: -36.083, lng: 146.94, r: 0.8, w: 1, side: 'nsw' },
  { name: 'North Albury', st: 'NSW', pc: '2640', lat: -36.06, lng: 146.93, r: 0.8, w: 1.5, side: 'nsw' },
  { name: 'West Albury', st: 'NSW', pc: '2640', lat: -36.075, lng: 146.895, r: 0.8, w: 1, side: 'nsw' },
  { name: 'Lavington', st: 'NSW', pc: '2641', lat: -36.04, lng: 146.94, r: 1.2, w: 2.5, side: 'nsw' },
  { name: 'Thurgoona', st: 'NSW', pc: '2640', lat: -36.045, lng: 146.99, r: 1.2, w: 1.5, side: 'nsw' },
  { name: 'Springdale Heights', st: 'NSW', pc: '2641', lat: -36.025, lng: 146.948, r: 0.6, w: 0.5, side: 'nsw' },
];
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, list, wOf) => {
  const tot = list.reduce((s, x) => s + wOf(x), 0);
  let v = r() * tot;
  for (const x of list) { v -= wOf(x); if (v <= 0) return x; }
  return list[list.length - 1];
};
const STREETS = ['High St', 'Lawrence St', 'Beechworth Rd', 'Melrose Dr', 'Dean St', 'Olive St', 'Wagga Rd', 'Urana Rd', 'Kiewa St', 'Table Top Rd', 'Mate St', 'Borella Rd'];
// day: Date 00:00 của ngày giao. opts: { n, awayShare, slotBias: 'uniform'|'late'|'early', manualShare, start:'08:00', end:'12:00', step:15 }
export function makeDay(seed, day, opts = {}) {
  const { n = 12, awayShare = 0.5, slotBias = 'uniform', manualShare = 0.15, startH = 8, endH = 12, step = 15 } = opts;
  const r = rng(seed);
  const slots = [];
  for (let m = startH * 60; m < endH * 60; m += step) slots.push(m);
  const wSlot = (m) => (slotBias === 'late' ? 1 + (3 * (m - startH * 60)) / ((endH - startH) * 60) : slotBias === 'early' ? 4 - (3 * (m - startH * 60)) / ((endH - startH) * 60) : 1);
  const free = [...slots];
  const orders = [];
  const geo = new Map();
  for (let i = 0; i < n; i += 1) {
    const away = r() < awayShare;
    const place = pick(r, PLACES.filter((p) => (p.side === 'nsw') === away), (p) => p.w);
    const ang = r() * Math.PI * 2;
    const rad = Math.sqrt(r()) * place.r;
    const lat = place.lat + (rad * Math.sin(ang)) / 111;
    const lng = place.lng + (rad * Math.cos(ang)) / (111 * Math.cos((place.lat * Math.PI) / 180));
    const manual = r() < manualShare || !free.length;
    let mins;
    if (manual) mins = pick(r, slots, wSlot);
    else {
      mins = pick(r, free, wSlot);
      free.splice(free.indexOf(mins), 1);
    }
    const at = new Date(day.getTime() + mins * 60000);
    const id = `o${i + 1}`;
    const address = `${1 + Math.floor(r() * 300)} ${STREETS[Math.floor(r() * STREETS.length)]}, ${place.name} ${place.st} ${place.pc}`;
    orders.push({
      id, number: i + 1, type: 'delivery', status: 'delivering', source: manual ? 'app' : 'web',
      deliverAt: at.toISOString(),
      ...(manual ? {} : { deliverBy: new Date(at.getTime() + step * 60000).toISOString() }),
      createdAt: new Date(day.getTime() - 86400000 * 2).toISOString(),
      customer: { name: `K${i + 1}`, phone: '', address }, items: [],
      _side: place.side, _place: place.name,
    });
    geo.set(id, { lat, lng, zone: `${place.name} ${place.pc}` });
  }
  return { orders, geo };
}
