// Cảnh báo đơn trùng: hai nhân viên cùng nhập một đơn, hoặc khách vừa đặt web vừa gọi điện.
import { normalizeText } from './text.js';
import { phoneKey } from './phoneKey.js';
import { weekKeyOf } from './prep.js';

// Khách: SĐT qua phoneKey DÙNG CHUNG (≥ 8 chữ số; +61/61 quy về 0 — D-g)
// nếu có, không thì tên đã bỏ dấu.
// Export để thẻ Công nợ (lib/opsReport) gộp nợ theo đúng cùng một khoá khách.
export const customerKey = (o) => {
  const digits = phoneKey(o.customer?.phone ?? '');
  if (digits.length >= 8) return `p${digits}`;
  const name = normalizeText(o.customer?.name ?? '').trim();
  return name ? `n${name}` : '';
};
// Tuần bán của đơn (Thứ 2 → Chủ nhật chứa ngày giao; chưa có ngày giao thì theo
// ngày tạo) — cùng định nghĩa tuần với Phiếu làm hàng (lib/prep).
// A4 (audit 06/12): kiểm trùng theo TUẦN, không theo ngày — trước đây đơn dời
// sang ngày khác trong cùng tuần bán là hết bị so trùng (S4/S12).
const weekOf = (o) => weekKeyOf(new Date(o?.deliverAt ?? o?.createdAt ?? Date.now()));
const itemsSig = (o) =>
  (o.items ?? [])
    .map((i) => `${normalizeText(i.name ?? '')}x${i.qty}`)
    .sort()
    .join('|');

// Đơn khác (chưa huỷ) của cùng khách, cùng tuần bán. sameItems: chỉ tính khi món giống hệt.
export function findDuplicate(order, orders, { excludeId, sameItems = false } = {}) {
  const key = customerKey(order);
  if (!key) return null;
  const week = weekOf(order);
  const sig = sameItems ? itemsSig(order) : null;
  return (
    orders.find(
      (o) =>
        o.id !== excludeId &&
        o.id !== order.id &&
        o.status !== 'cancelled' &&
        customerKey(o) === key &&
        weekOf(o) === week &&
        (!sameItems || itemsSig(o) === sig),
    ) ?? null
  );
}

// Map orderId → số đơn trùng (cùng khách, cùng tuần bán, món giống hệt) để gắn chip trên thẻ đơn
export function duplicateNumbers(orders) {
  const groups = new Map();
  for (const o of orders) {
    if (o.status === 'cancelled') continue;
    const key = customerKey(o);
    if (!key) continue;
    const g = `${key}|${weekOf(o)}|${itemsSig(o)}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(o);
  }
  const out = new Map();
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    for (const o of list) out.set(o.id, list.filter((x) => x.id !== o.id).map((x) => x.number));
  }
  return out;
}
