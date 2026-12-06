import { useEffect, useRef, useState } from 'react';
import useCloudList from './useCloudList';
import { runFromSpec } from '../lib/sync';
import { DEFAULT_ZONES } from '../lib/shippingZones';

// Thông tin quán (tên, SĐT, địa chỉ, logo) lưu trên máy chủ, mọi máy dùng chung; chỉ chủ quán sửa được.
// Tuỳ chọn riêng từng máy (âm báo, ứng dụng bản đồ, lần sao lưu gần nhất) lưu trong localStorage của máy đó.
const STORAGE_KEY = 'restaurant-app.settings';

export const SHOP_KEYS = ['shopName', 'shopPhone', 'shopAddress', 'logo', 'shippingZones', 'webOrdering', 'weatherLog', 'prepPrintMarks', 'fuelPriceAuto', 'routeMode'];

const SHOP_DEFAULTS = {
  shopName: '',
  shopPhone: '',
  shopAddress: '', // điểm xuất phát lộ trình giao khi không lấy được GPS
  logo: null, // ảnh dạng data URL, đã thu nhỏ
  shippingZones: null, // null: dùng DEFAULT_ZONES trong lib/shippingZones
  webOrdering: null, // website đặt món: { enabled, leadMinutes }; null = đang nhận đơn, đặt trước 30 phút
  weatherLog: null, // thời tiết từng tuần do chủ quán chọn { '2026-11-16': 'hot' | 'mild' | 'cold' | 'rain' }, cho ô Dự báo
  prepPrintMarks: null, // mốc đã in phiếu làm hàng theo tuần { '2026-11-30': { items: { tên món: số phần }, printedAt } }, cho mục "Danh sách thêm"
  fuelPriceAuto: null, // giá dầu tự động (Servo Saver) do cron hằng ngày ghi: { centsPerLitre, fuelType, station, priceUpdatedAt, fetchedAt }; app chỉ đọc
  routeMode: 'area', // cách xếp lộ trình giao (B7, PR #113-4): 'area' = theo khu vực có ràng buộc khung giờ (mặc định); 'time' = theo giờ hẹn. Chọn trong Cài đặt, màn Đơn ship không còn công tắc
};

const DEVICE_DEFAULTS = {
  theme: 'light', // giao diện: 'light' (sáng) hoặc 'dark' (tối); lưu riêng từng máy
  dueSound: true, // kêu + rung khi đơn sắp tới giờ giao / trễ giờ
  keepAwake: false, // giữ màn hình luôn sáng khi mở app (máy để ở quán cả ngày)
  autoPrint: false, // tự in bill khi có đơn website mới; chỉ bật trên 1 máy để bill không in trùng
  lastBackupAt: null,
  profitTarget: null, // mục tiêu lợi nhuận mỗi tuần (A$) cho biểu đồ ở Màn hình chính; lưu riêng máy này
  // Ứng dụng bản đồ khi bấm địa chỉ / mở lộ trình: iPhone, iPad mặc định Apple Maps, máy khác Google Maps
  mapsApp:
    /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))
      ? 'apple'
      : 'google',
};

// Đọc cài đặt cũ trên máy (bản trước lưu cả thông tin quán ở đây)
export function loadLocalSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

const fromRow = (row) => ({ ...row.data, id: row.id });
// D-h (issue #113): ghi cài đặt quán theo TỪNG KHOÁ đổi (spec shopSetting trong
// lib/sync → RPC patch_shop_setting) thay vì ghi đè cả khối như trước — hai máy
// sửa hai khoá khác nhau không còn đè nhau, và bản cũ trên máy không đè mất
// fuelPriceAuto do cron giá dầu ghi. Chưa có RPC thì lib/sync tự lùi về ghi cả
// khối (fallbackData) kèm kiểm tra 0 dòng = lỗi (A7).
const write = ({ changed }) =>
  changed.flatMap(([old, next]) => {
    const data = Object.fromEntries(SHOP_KEYS.map((k) => [k, next[k] ?? SHOP_DEFAULTS[k]]));
    // Máy chủ (place_web_order) đọc vùng ship dạng danh sách; null làm mọi đơn giao hàng từ website bị lỗi
    if (!Array.isArray(data.shippingZones)) data.shippingZones = DEFAULT_ZONES;
    return SHOP_KEYS.filter(
      (k) => JSON.stringify(old?.[k] ?? SHOP_DEFAULTS[k]) !== JSON.stringify(next[k] ?? SHOP_DEFAULTS[k]),
    ).map((k) => {
      const spec = {
        kind: 'shopSetting',
        rowId: next.id,
        key: k,
        value: k === 'shippingZones' ? data.shippingZones : (next[k] ?? SHOP_DEFAULTS[k]),
        fallbackData: data,
      };
      return { rowId: next.id, run: runFromSpec(spec), spec, onDone: () => {} };
    });
  });

export default function useSettings() {
  const [device, setDevice] = useState(() => {
    const saved = loadLocalSettings();
    return Object.fromEntries(Object.keys(DEVICE_DEFAULTS).map((k) => [k, saved[k] ?? DEVICE_DEFAULTS[k]]));
  });
  const { list, setList } = useCloudList('shop_settings', { fromRow, write });
  const [draft, setDraft] = useState(null); // thông tin quán đang gõ, gửi lên sau khi ngừng gõ
  const timer = useRef(null);

  const shop = {
    ...SHOP_DEFAULTS,
    ...Object.fromEntries(SHOP_KEYS.filter((k) => list[0]?.[k] != null).map((k) => [k, list[0][k]])),
    ...draft,
  };
  const settings = { ...shop, ...device };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...loadLocalSettings(), ...device }));
    } catch {
      // Không lưu được (bộ nhớ đầy, chế độ ẩn danh...): vẫn dùng được trong phiên hiện tại.
    }
  }, [device]);

  useEffect(() => {
    document.title = settings.shopName ? `${settings.shopName} – Nhận order` : 'Nhận order';
    // Tên dưới icon khi iPhone "Thêm vào MH chính"
    document
      .querySelector('meta[name="apple-mobile-web-app-title"]')
      ?.setAttribute('content', settings.shopName || 'Nhận order');
  }, [settings.shopName]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const updateSettings = (patch) => {
    const devicePatch = Object.fromEntries(Object.entries(patch).filter(([k]) => !SHOP_KEYS.includes(k)));
    const shopPatch = Object.fromEntries(Object.entries(patch).filter(([k]) => SHOP_KEYS.includes(k)));
    if (Object.keys(devicePatch).length) setDevice((d) => ({ ...d, ...devicePatch }));
    if (!Object.keys(shopPatch).length) return;
    const nextDraft = { ...draft, ...shopPatch };
    setDraft(nextDraft);
    // Gõ tên / SĐT / địa chỉ: chờ ngừng gõ 0,6 giây rồi mới lưu, tránh gửi từng chữ
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setList((rows) => (rows[0] ? [{ ...rows[0], ...nextDraft }, ...rows.slice(1)] : rows));
      setDraft(null);
    }, 600);
  };

  return { settings, updateSettings };
}
