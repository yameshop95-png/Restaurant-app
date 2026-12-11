// Vị trí GPS + đổi địa chỉ thành toạ độ (OpenStreetMap Nominatim, miễn phí, không cần key).
// Quy định của Nominatim: tối đa 1 yêu cầu / giây và phải lưu lại kết quả, nên mỗi địa chỉ chỉ tìm một lần.
import { normalizeText } from '../hooks/useCustomers';

const CACHE_KEY = 'restaurant-app.geocache';
const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
const COUNTRY = 'au'; // quán ở Úc: chỉ tìm địa chỉ trong nước Úc cho chính xác
const RETRY_NOT_FOUND_MS = 7 * 86400000; // địa chỉ không tìm thấy: thử lại sau 7 ngày

function loadCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) ?? {};
  } catch {
    return {};
  }
}
function saveCache(cache) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    // bộ nhớ đầy: lần sau tìm lại
  }
}

const cacheKey = (address) => normalizeText(address).replace(/\s+/g, ' ');

// Kết quả đã lưu: { lat, lng, zone } | { notFound: true } | undefined (chưa tìm)
export function cachedGeocode(address) {
  const hit = loadCache()[cacheKey(address)];
  if (hit?.notFound && Date.now() - hit.at > RETRY_NOT_FOUND_MS) return undefined;
  return hit;
}

// Vùng = suburb + postcode, VD "Haymarket 2000"
function zoneOf(a = {}) {
  const area = a.suburb || a.city_district || a.town || a.village || a.city || a.county || '';
  return [area, a.postcode].filter(Boolean).join(' ') || null;
}

// --- Toạ độ dán sẵn trong địa chỉ (kiểu Apple Maps) ---
// Copy địa chỉ từ Apple Maps thì cuối địa chỉ có dòng toạ độ, ví dụ
// "36.12636° S, 146.88284° E". Gửi nguyên dòng này cho Nominatim thì nó
// không tìm thấy gì (đơn #133/#134/#142 đợt 12/12/2026 mất toạ độ vì vậy),
// nên: (1) có dòng toạ độ thì đọc thẳng — toạ độ khách ghim trên bản đồ
// còn chính xác hơn tra theo tên đường; (2) khi vẫn phải tra Nominatim
// thì bỏ dòng toạ độ khỏi câu tra.
const COORD_PAIR_RE = /(-?\d{1,3}\.\d+)\s*°?\s*([NSEW])?\s*,\s*(-?\d{1,3}\.\d+)\s*°?\s*([NSEW])?/i;

// Đọc cặp toạ độ trong văn bản địa chỉ. Trả { lat, lng } hoặc null.
// Chỉ nhận khi có dấu °, chữ bán cầu (S/N/E/W) hoặc vĩ độ mang dấu âm —
// tránh nhận nhầm các cặp số thập phân khác trong địa chỉ.
export function coordsFromAddress(address) {
  if (!address) return null;
  const m = String(address).match(COORD_PAIR_RE);
  if (!m) return null;
  if (!m[0].includes('°') && !m[2] && !m[4] && !m[1].startsWith('-')) return null;
  let lat = Number(m[1]);
  let lng = Number(m[3]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  const lh = (m[2] || '').toUpperCase();
  const gh = (m[4] || '').toUpperCase();
  if (lh === 'S') lat = -Math.abs(lat);
  if (lh === 'N') lat = Math.abs(lat);
  if (gh === 'W') lng = -Math.abs(lng);
  if (gh === 'E') lng = Math.abs(lng);
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

// Bỏ dòng toạ độ khỏi địa chỉ trước khi gửi đi tra (dòng chỉ chứa toạ độ
// thì bỏ cả dòng; toạ độ nằm chung dòng với chữ thì chỉ xoá phần toạ độ).
export function stripCoordsFromAddress(address) {
  if (!address) return address;
  return String(address)
    .split('\n')
    .map((line) => {
      if (!coordsFromAddress(line)) return line;
      const rest = line.replace(COORD_PAIR_RE, '').replace(/^[\s,;]+|[\s,;]+$/g, '');
      return /[\p{L}\d]/u.test(rest) ? rest : null;
    })
    .filter((line) => line !== null)
    .join('\n')
    .trim();
}

const SUBURB_LINE_RE = /^(.+?)\s+(?:VIC|NSW|QLD|SA|WA|TAS|NT|ACT)\s+(\d{4})$/i;

// Vùng (suburb + postcode) đọc từ chính dòng địa chỉ, cùng dạng với
// zoneOf của Nominatim — VD "Wodonga VIC 3690" → "Wodonga 3690".
export function zoneFromAddressText(address) {
  if (!address) return null;
  for (const line of String(address).split('\n')) {
    const m = line.trim().match(SUBURB_LINE_RE);
    if (m) return `${m[1].trim()} ${m[2]}`;
  }
  return null;
}

let lastRequestAt = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function geocode(address) {
  const cached = cachedGeocode(address);
  if (cached) return cached.notFound ? null : cached;

  // Toạ độ dán sẵn trong địa chỉ (Apple Maps): dùng thẳng, khỏi tra mạng,
  // lưu cache như kết quả tra bình thường.
  const pinned = coordsFromAddress(address);
  if (pinned) {
    const result = { ...pinned, zone: zoneFromAddressText(address) };
    const cache = loadCache();
    cache[cacheKey(address)] = result;
    saveCache(cache);
    return result;
  }

  const wait = lastRequestAt + 1100 - Date.now();
  if (wait > 0) await sleep(wait);
  lastRequestAt = Date.now();

  const query = stripCoordsFromAddress(address) || address;
  const url = `${NOMINATIM}?format=jsonv2&addressdetails=1&limit=1&countrycodes=${COUNTRY}&q=${encodeURIComponent(query)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Không tra được bản đồ (lỗi ${res.status}), thử lại sau`);
  const [hit] = await res.json();

  const result = hit ? { lat: Number(hit.lat), lng: Number(hit.lon), zone: zoneOf(hit.address) } : null;
  const cache = loadCache();
  cache[cacheKey(address)] = result ?? { notFound: true, at: Date.now() };
  saveCache(cache);
  return result;
}

export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Máy không hỗ trợ GPS'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      (err) =>
        reject(
          new Error(err.code === 1 ? 'Chưa cho phép app dùng vị trí' : 'Không lấy được vị trí GPS, thử lại ngoài trời')
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
    );
  });
}

// Khoảng cách đường chim bay (km)
export function distanceKm(a, b) {
  const R = 6371;
  const rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Chỉ đường lái xe qua các điểm theo thứ tự, mở bằng Apple Maps hoặc Google Maps.
// Google cho tối đa 9 điểm dừng giữa đường nên lấy 10 điểm đầu; Apple Maps (iOS 18.4+) dùng cùng giới hạn cho chắc.
export const MAX_ROUTE_STOPS = 10;

export function directionsUrl(start, points, app = 'google') {
  const fmt = (p) => `${p.lat},${p.lng}`;
  const stops = points.slice(0, MAX_ROUTE_STOPS);
  const destination = fmt(stops[stops.length - 1]);
  const between = stops.slice(0, -1).map(fmt);
  if (app === 'apple') {
    // Không có điểm xuất phát thì Apple Maps tự tính từ vị trí hiện tại
    const params = new URLSearchParams({ destination, mode: 'driving' });
    if (start) params.set('source', fmt(start));
    for (const w of between) params.append('waypoint', w);
    return `https://maps.apple.com/directions?${params}`;
  }
  const params = new URLSearchParams({ api: '1', travelmode: 'driving', destination });
  if (start) params.set('origin', fmt(start));
  if (between.length) params.set('waypoints', between.join('|'));
  return `https://www.google.com/maps/dir/?${params}`;
}

// Chia lộ trình dài thành các đoạn, mỗi đoạn tối đa maxStops điểm, để link chỉ đường
// không bị directionsUrl cắt mất điểm cuối khi chuyến có hơn MAX_ROUTE_STOPS điểm.
// Đoạn sau lấy điểm cuối của đoạn trước làm điểm bắt đầu (origin) nên các đoạn nối
// nhau liền mạch, không điểm nào bị sót hay lặp. Trả về [{ origin, points }] — đưa
// thẳng vào directionsUrl(origin, points, app) cho từng đoạn.
export function routeSegments(start, points, maxStops = MAX_ROUTE_STOPS) {
  const segments = [];
  for (let i = 0; i < points.length; i += maxStops) {
    segments.push({ origin: i === 0 ? start : points[i - 1], points: points.slice(i, i + maxStops) });
  }
  return segments;
}
