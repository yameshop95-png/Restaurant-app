// Tìm vùng giao của địa chỉ, cùng quy tắc với src/lib/shippingZones.js và hàm match_zone trên máy chủ
// (máy chủ tính lại phí khi tạo đơn, ở đây chỉ để báo sớm cho khách). Viết lại ở đây vì hàm của
// app import không có đuôi .js, máy chủ Node của Vercel không đọc được.
import { normalizeText } from '../lib/text.js';

export const DEFAULT_ZONES = [
  { id: 'wodonga', name: 'Wodonga – West Wodonga', fee: 2, places: ['Wodonga', 'West Wodonga', '3690'] },
  { id: 'albury', name: 'Albury', fee: 5, places: ['Albury', 'South Albury', 'East Albury', 'North Albury', '2640'] },
  { id: 'lavington', name: 'Lavington – Thurgoona', fee: 7, places: ['Lavington', 'Thurgoona', '2641'] },
];

const STREET = /^(st|street|rd|road|pl|place|ave|avenue|dr|drive|cres|crescent|ct|court|way|ln|lane|hwy|highway|pde|parade|cct|circuit|cl|close|tce|terrace|blvd|gr|grove)\b/;

export function matchZone(address, zones = DEFAULT_ZONES) {
  const text = ` ${normalizeText(address ?? '').replace(/[^a-z0-9]+/g, ' ')} `;
  if (!text.trim()) return null;
  let best = null;
  for (const zone of zones) {
    for (const place of zone.places ?? []) {
      const key = normalizeText(String(place)).replace(/[^a-z0-9]+/g, ' ').trim();
      if (!key) continue;
      let at = text.indexOf(` ${key} `);
      while (at >= 0 && STREET.test(text.slice(at + key.length + 2))) at = text.indexOf(` ${key} `, at + 1);
      if (at < 0) continue;
      const score = /^\d+$/.test(key) ? key.length / 100 : key.length;
      if (!best || score > best.score) best = { zone, score };
    }
  }
  return best?.zone ?? null;
}
