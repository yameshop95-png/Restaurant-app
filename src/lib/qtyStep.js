import { dishKey } from './dishKey';

// Món bán theo ký mà khách hay đặt nửa ký (Paul, 3/12/2026): Bánh cuốn và
// Bánh ướt chọn số lượng theo bước 0,5 kg — ở cả form nhận đơn trong app lẫn
// website đặt món; mọi món khác bước 1 như cũ (kể cả Bánh Chưng/Bánh Tét:
// cũng bán theo ký nhưng là bánh nguyên cái). Nhận diện theo khoá món đã
// chuẩn hoá (dishKey) nên tên ghi kèm định lượng ("Bánh cuốn 1kg") vẫn khớp.
// Phía máy chủ, place_web_order nhận số lượng theo bước 0,5 cho mọi món
// (sql/web_order_dedupe.sql) — quán luôn xác nhận tay từng đơn web nên an toàn.
const HALF_STEP_KEYS = new Set(['banh cuon', 'banh uot']);

export const qtyStepForName = (name) => (HALF_STEP_KEYS.has(dishKey(name ?? '')) ? 0.5 : 1);
