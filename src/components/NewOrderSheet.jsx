import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, BookOpen, History, MapPin, Minus, Phone, Plus, ShoppingBag, Truck, UserRound, X } from 'lucide-react';
import { sameCustomer, searchCustomers } from '../hooks/useCustomers';
import { ORDER_TYPES, statusLabel } from '../lib/orderStatus';
import { isLegacyOrder } from '../lib/legacyOrder';
import { findDuplicate } from '../lib/duplicates';
import { DEFAULT_ZONES, matchZone } from '../lib/shippingZones';
import { qtyStepForName } from '../lib/qtyStep';
import { slotWarning } from '../lib/deliverySlots';
import { formatMoney, itemsTotal, orderTotal } from '../lib/stats';

const TITLE = { pickup: 'Tạo đơn đến lấy', delivery: 'Tạo đơn giao hàng' };

// Bước số lượng theo món: Bánh cuốn/Bánh ướt đi bước 0,5 kg, món khác bước 1
// (quy tắc chung với website ở lib/qtyStep.js).
export const qtyStepOf = (dish) => qtyStepForName(dish?.name);

// "YYYY-MM-DDTHH:mm" theo giờ máy, dùng cho ô ngày/giờ
const localDateTime = (date = new Date()) => {
  const d = new Date(date);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

const moneyText = (n) => (n ? String(n) : '');

// Thứ Bảy gần nhất (hôm nay là thứ Bảy thì lấy hôm nay) dạng "YYYY-MM-DD" —
// ngày giao mặc định của đơn mới, đúng nhịp bán cuối tuần của quán (B4).
export function nextSaturdayKey(from = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7));
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Ghép ngày + giờ thành deliverAt (A4): có ngày mà TRỐNG giờ thì KHÔNG làm mất
// ngày như trước (deliverAt từng thành null) — lấy giờ mặc định (đơn giao: đầu
// khung giao 07:00; đơn đến lấy: 12:00) và đặt cờ timeTbd để app hiện chip
// "Chưa hẹn giờ". Không có ngày thì vẫn để trống như quyết định #98.
export function composeDeliverAt(form, isDelivery) {
  if (!form.date) return { deliverAt: null, timeTbd: false };
  if (form.time) return { deliverAt: new Date(`${form.date}T${form.time}`).toISOString(), timeTbd: false };
  const fallback = isDelivery ? '07:00' : '12:00';
  return { deliverAt: new Date(`${form.date}T${fallback}`).toISOString(), timeTbd: true };
}

function initialForm(order) {
  if (!order) {
    return {
      name: '',
      phone: '',
      address: '',
      date: nextSaturdayKey(),
      time: '',
      table: '',
      note: '',
      shippingFee: '',
      discount: '',
    };
  }
  const due = order.deliverAt ? localDateTime(order.deliverAt) : '';
  return {
    name: order.customer?.name ?? '',
    phone: order.customer?.phone ?? '',
    address: order.customer?.address ?? '',
    date: due.slice(0, 10),
    time: due.slice(11, 16),
    table: order.table ?? '',
    note: order.note ?? '',
    shippingFee: moneyText(order.shippingFee),
    discount: moneyText(order.discount),
  };
}

// "" -> 0, "4,50" -> 4.5, chữ linh tinh -> NaN
const parseMoney = (text) => (text.trim() ? Number(text.replace(',', '.')) : 0);

const initialQty = (order, menu) =>
  Object.fromEntries(
    (order?.items ?? []).flatMap((i) => {
      const m = menu.find((m) => m.name === i.name);
      return m ? [[m.id, i.qty]] : [];
    })
  );

// Đơn giao hàng: bắt buộc tên, địa chỉ, món. Đơn đến lấy: bắt buộc tên, món.
// SĐT và ngày/giờ không bắt buộc (Paul, 29/11/2026): khách chưa cho SĐT hoặc chưa
// chốt giờ vẫn tạo đơn được, bổ sung sau bằng Sửa đơn — đơn giao thiếu giờ hiện
// chip "Thiếu giờ giao" ở danh sách đơn. SĐT có nhập thì vẫn phải đủ 8 chữ số.
export function validate(form, items, isDelivery, subtotal) {
  const errors = {};
  const phoneDigits = form.phone.replace(/\D/g, '').length;
  if (!form.name.trim()) errors.name = 'Nhập tên khách hàng';
  if (phoneDigits > 0 && phoneDigits < 8) errors.phone = 'Số điện thoại chưa đúng';
  if (isDelivery && !form.address.trim()) errors.address = 'Nhập địa chỉ';
  if (!items.length) errors.items = 'Chọn ít nhất 1 món';
  const fee = parseMoney(form.shippingFee);
  const discount = parseMoney(form.discount);
  if (!Number.isFinite(fee) || fee < 0) errors.shippingFee = 'Phí ship chưa đúng';
  if (!Number.isFinite(discount) || discount < 0) errors.discount = 'Giảm giá chưa đúng';
  else if (discount > subtotal + (Number.isFinite(fee) ? fee : 0)) errors.discount = 'Giảm nhiều hơn tổng tiền';
  return errors;
}

function Field({ label, error, required = true, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-sm text-red-600">{error}</span>}
    </label>
  );
}

const inputClass = (error) =>
  `w-full rounded-xl border px-4 py-3 text-base outline-none focus:ring-2 ${
    error ? 'border-red-400 focus:ring-red-100' : 'border-slate-300 focus:border-blue-500 focus:ring-blue-100'
  }`;

// Truyền `order` để sửa đơn đã tạo; không truyền là tạo đơn mới.
export default function NewOrderSheet({ type, order, menu, customers = [], orders = [], zones = DEFAULT_ZONES, webOrdering = null, onSubmit, onClose }) {
  // Sửa đơn: loại đơn lấy theo chính ĐƠN (không theo tab đang mở — tìm kiếm có thể
  // mở ra đơn khác loại) và cho phép đổi Giao hàng ↔ Đến lấy ngay trong form khi
  // đơn chưa đi giao (đang chờ xử lý / đã nấu xong).
  // A4+B4 (audit 06/12): TẠO MỚI cũng chọn loại ngay trong form — trước đây mở form
  // từ Chờ nấu là đơn luôn thành "đến lấy" vì khoá cứng theo tab đang mở (S4).
  const canSwitchType = !!order && (order.status === 'pending' || order.status === 'done');
  const [formType, setFormType] = useState(() =>
    order ? (order.type === 'delivery' ? 'delivery' : 'pickup') : type === 'delivery' ? 'delivery' : 'pickup',
  );
  const activeType = order && !canSwitchType ? (order.type === 'delivery' ? 'delivery' : 'pickup') : formType;
  const isDelivery = activeType === 'delivery';
  const typeInfo = ORDER_TYPES[isDelivery ? 'delivery' : 'pickup'];
  const [form, setForm] = useState(() => initialForm(order));
  const [qty, setQty] = useState(() => initialQty(order, menu));
  // Ghi chú riêng từng món, theo id món trong thực đơn
  const [itemNotes, setItemNotes] = useState(() =>
    Object.fromEntries(
      (order?.items ?? []).flatMap((i) => {
        const m = menu.find((m) => m.name === i.name);
        return m && i.note ? [[m.id, i.note]] : [];
      })
    )
  );
  // Đơn gần nhất của khách vừa chọn, để "Đặt lại như lần trước"
  const [lastOrder, setLastOrder] = useState(null);
  const [reorderMsg, setReorderMsg] = useState(null);
  // Món không còn trong thực đơn hiện tại: giữ nguyên khi sửa đơn
  const [extraItems] = useState(() => (order?.items ?? []).filter((i) => !menu.some((m) => m.name === i.name)));
  // Khi sửa đơn, món đã có trong đơn giữ giá lúc đặt dù thực đơn đã đổi giá
  const [orderedPrice] = useState(() => Object.fromEntries((order?.items ?? []).map((i) => [i.name, i.price])));
  const priceOf = (m) => orderedPrice[m.name] ?? m.price;
  // Món hết chỉ hiện nếu đơn đang sửa đã có món đó
  const choices = menu.filter((m) => m.available !== false || qty[m.id] > 0);
  const [submitted, setSubmitted] = useState(false);
  const [showSuggest, setShowSuggest] = useState(false);
  const scrollRef = useRef(null);

  // Phí ship tự tính theo vùng của địa chỉ, cho tới khi người dùng tự gõ phí khác.
  // Sửa đơn cũ: giữ phí đã lưu, chỉ tính lại khi đổi địa chỉ.
  const zone = isDelivery ? matchZone(form.address, zones) : null;
  const [feeAuto, setFeeAuto] = useState(() => !order || !order.shippingFee);
  const firstZone = useRef(zone?.id);
  useEffect(() => {
    if (!isDelivery || !feeAuto) return;
    if (order && zone?.id === firstZone.current) return;
    setForm((f) => ({ ...f, shippingFee: zone ? String(zone.fee) : '' }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zone?.id, zone?.fee, feeAuto]);

  const suggestions = showSuggest ? searchCustomers(customers, form.name) : [];
  const pickCustomer = (c) => {
    setForm((f) => ({ ...f, name: c.name, phone: c.phone, address: c.address }));
    setShowSuggest(false);
    if (!order) {
      const previous = orders
        .filter((o) => o.customer && o.status !== 'cancelled' && sameCustomer(o.customer, c))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      setLastOrder(previous ?? null);
      setReorderMsg(null);
    }
  };

  // Chép món (và ghi chú món, phí ship) của đơn gần nhất. Món đã hết hoặc không còn trong thực đơn thì bỏ qua và báo lại.
  const reorder = () => {
    const nextQty = {};
    const nextNotes = {};
    const skipped = [];
    for (const i of lastOrder.items) {
      const m = menu.find((m) => m.name === i.name);
      if (!m || m.available === false) {
        skipped.push(i.name);
        continue;
      }
      nextQty[m.id] = i.qty;
      if (i.note) nextNotes[m.id] = i.note;
    }
    setQty(nextQty);
    setItemNotes(nextNotes);
    // Phí ship lấy theo vùng nếu nhận ra địa chỉ, không thì lấy phí lần trước
    if (isDelivery && lastOrder.shippingFee && !zone) setForm((f) => ({ ...f, shippingFee: String(lastOrder.shippingFee) }));
    setReorderMsg(skipped.length ? `Không thêm được (đã hết hoặc bỏ khỏi thực đơn): ${skipped.join(', ')}` : 'Đã chọn lại các món của lần trước');
  };

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // Khung giờ ship: mỗi khung 15 phút chỉ một đơn giao. Nhập tay vào khung đã có
  // đơn thì CHỈ CẢNH BÁO và gợi ý khung trống gần nhất — vẫn lưu được (James chọn
  // 14/12). Website và bot thì khách chỉ chọn được khung trống.
  const slotWarn = useMemo(
    () => (isDelivery && form.date && form.time ? slotWarning({ date: form.date, time: form.time, orders, webOrdering, excludeId: order?.id }) : null),
    [isDelivery, form.date, form.time, orders, webOrdering, order?.id],
  );
  const change = (id, delta) => setQty((q) => ({ ...q, [id]: Math.max(0, (q[id] ?? 0) + delta) }));

  const items = [
    ...menu
      .filter((m) => qty[m.id] > 0)
      .map((m) => {
        const note = itemNotes[m.id]?.trim();
        return { name: m.name, price: priceOf(m), qty: qty[m.id], ...(note && { note }) };
      }),
    ...extraItems,
  ];
  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);
  const count = items.reduce((sum, i) => sum + i.qty, 0);
  const fee = isDelivery ? parseMoney(form.shippingFee) || 0 : 0;
  const discount = parseMoney(form.discount) || 0;
  const total = Math.max(0, subtotal + fee - discount);

  // Chỉ hiện lỗi sau lần bấm "Tạo đơn" đầu tiên, rồi cập nhật theo từng lần gõ.
  const errors = submitted ? validate(form, items, isDelivery, subtotal) : {};

  const submit = () => {
    setSubmitted(true);
    if (Object.keys(validate(form, items, isDelivery, subtotal)).length) {
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const round = (n) => Math.round(n * 100) / 100;
    // Có ngày mà trống giờ: giữ ngày bằng giờ mặc định + cờ timeTbd (A4).
    // Không có ngày: deliverAt vẫn null như quyết định #98.
    const { deliverAt, timeTbd } = composeDeliverAt(form, isDelivery);
    // Đơn mới: cùng khách đã có đơn (chưa huỷ) cùng ngày → hỏi lại, tránh 2 người nhập cùng 1 đơn
    if (!order) {
      const draft = {
        customer: { name: form.name.trim(), phone: form.phone.trim() },
        deliverAt,
        items,
      };
      const dup = findDuplicate(draft, orders);
      if (dup) {
        const same = findDuplicate(draft, orders, { sameItems: true });
        const at = new Date(dup.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
        const msg = same
          ? `Đơn #${same.number} của ${same.customer?.name || 'khách này'} đã có y hệt món này cùng tuần (tạo lúc ${at}). Vẫn tạo thêm đơn mới?`
          : `Khách ${dup.customer?.name || ''} đã có đơn #${dup.number} cùng tuần (tạo lúc ${at}). Vẫn tạo thêm đơn mới?`;
        if (!window.confirm(msg)) return;
      }
    }
    onSubmit({
      type: activeType,
      timeTbd,
      customer: {
        name: form.name.trim(),
        phone: form.phone.trim(),
        // Sửa đơn: giữ địa chỉ đã có kể cả khi đổi sang đến lấy, để đổi ngược lại không mất
        address: order ? form.address.trim() : isDelivery ? form.address.trim() : '',
      },
      deliverAt,
      // Số bàn chỉ còn ở đơn tại quán của bản cũ: giữ nguyên khi sửa
      table: order ? form.table.trim() : isDelivery ? '' : form.table.trim(),
      note: form.note,
      items,
      shippingFee: round(fee),
      discount: round(discount),
    });
    onClose();
  };

  // Đơn sổ giấy (lịch sử mùa trước): chỉ xem, không sửa — hiện tóm tắt đơn thay
  // cho form sửa, để không ai sửa nhầm số liệu lịch sử và không nhầm với đơn mới.
  if (order && isLegacyOrder(order)) {
    return (
      <div className="staff-scrim fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
        <div className="staff-sheet flex max-h-[95vh] w-full flex-col rounded-t-3xl bg-card sm:max-w-lg sm:rounded-3xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 className="text-lg font-bold text-slate-900">Đơn #{order.number} · Sổ giấy</h2>
            <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Đóng">
              <X size={22} />
            </button>
          </div>
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <p className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-sm font-semibold text-amber-800">
              <BookOpen size={18} className="mt-0.5 shrink-0" />
              Đơn nhập từ sổ giấy (mùa trước) — chỉ xem, không sửa được, để giữ đúng số liệu lịch sử. Cần sửa thì báo James.
            </p>
            {order.customer?.name && (
              <div className="space-y-0.5">
                <p className="text-base font-bold text-slate-900">{order.customer.name}</p>
                {order.customer.phone && <p className="text-sm text-slate-500">{order.customer.phone}</p>}
                {order.customer.address && <p className="text-sm text-slate-500">{order.customer.address}</p>}
              </div>
            )}
            <p className="text-sm text-slate-500">
              {order.type === 'delivery' ? 'Giao hàng' : 'Đến lấy'} · {statusLabel(order.status)} · {order.paid ? 'Đã thu tiền' : 'Chưa thu tiền'}
              {order.deliverAt ? ` · ${new Date(order.deliverAt).toLocaleString('vi-VN')}` : ''}
            </p>
            <ul className="divide-y divide-slate-100">
              {(order.items ?? []).map((i, idx) => (
                <li key={idx} className="flex items-baseline justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="font-semibold text-slate-900">{i.name}</span>
                    <span className="block text-sm text-slate-500">
                      {i.qty} × {formatMoney(i.price)}
                      {i.note ? ` · ${i.note}` : ''}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-900">{formatMoney(i.qty * i.price)}</span>
                </li>
              ))}
            </ul>
            <div className="space-y-1 border-t border-slate-200 pt-3 text-sm">
              <p className="flex justify-between text-slate-500">
                <span>Tạm tính</span>
                <span className="tabular-nums">{formatMoney(itemsTotal(order))}</span>
              </p>
              {Number(order.shippingFee) > 0 && (
                <p className="flex justify-between text-slate-500">
                  <span>Phí ship</span>
                  <span className="tabular-nums">{formatMoney(order.shippingFee)}</span>
                </p>
              )}
              {Number(order.discount) > 0 && (
                <p className="flex justify-between text-slate-500">
                  <span>Giảm giá</span>
                  <span className="tabular-nums">−{formatMoney(order.discount)}</span>
                </p>
              )}
              <p className="flex justify-between text-base font-bold text-slate-900">
                <span>Tổng</span>
                <span className="tabular-nums">{formatMoney(orderTotal(order))}</span>
              </p>
            </div>
            {order.note && <p className="rounded-2xl bg-slate-50 px-3 py-2.5 text-sm text-slate-600">{order.note}</p>}
          </div>
          <div className="border-t border-slate-200 px-5 py-4">
            <button onClick={onClose} className="w-full rounded-2xl bg-slate-900 py-3.5 text-base font-semibold text-white">
              Đóng
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="staff-scrim fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div className="staff-sheet flex max-h-[95vh] w-full flex-col rounded-t-3xl bg-card sm:max-w-lg sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="text-lg font-bold text-slate-900">{order ? `Sửa đơn #${order.number}` : TITLE[activeType]}</h2>
          <button onClick={onClose} className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Đóng">
            <X size={22} />
          </button>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {(!order || canSwitchType) && (
            <div>
              <p className="mb-1 text-sm font-semibold text-slate-700">Loại đơn</p>
              <div className="grid grid-cols-2 gap-2" role="group" aria-label="Loại đơn">
                <button
                  type="button"
                  onClick={() => setFormType('delivery')}
                  aria-pressed={isDelivery}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold ${isDelivery ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'}`}
                >
                  <Truck size={16} /> Giao hàng
                </button>
                <button
                  type="button"
                  onClick={() => setFormType('pickup')}
                  aria-pressed={!isDelivery}
                  className={`flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-sm font-semibold ${!isDelivery ? 'border-blue-500 bg-blue-500 text-white' : 'border-slate-300 bg-white text-slate-600 active:bg-slate-100'}`}
                >
                  <ShoppingBag size={16} /> Đến lấy
                </button>
              </div>
              {order && formType !== (order.type === 'delivery' ? 'delivery' : 'pickup') && (
                <p className="mt-1.5 text-xs font-semibold text-amber-700">
                  {isDelivery
                    ? 'Đã đổi sang giao hàng: cần có địa chỉ, phí ship tự tính theo vùng.'
                    : 'Đã đổi sang đến lấy: phí ship tính về 0, địa chỉ vẫn giữ trong đơn.'}
                </p>
              )}
            </div>
          )}

          <Field label="Tên khách hàng" error={errors.name}>
            <div className="relative">
              <input
                value={form.name}
                onChange={(e) => {
                  set('name')(e);
                  setShowSuggest(true);
                }}
                onFocus={() => setShowSuggest(true)}
                // Trễ một chút để kịp nhận cú chạm vào gợi ý
                onBlur={() => setTimeout(() => setShowSuggest(false), 150)}
                placeholder="Gõ tên hoặc SĐT để tìm khách cũ"
                autoComplete="off"
                className={inputClass(errors.name)}
              />
              {suggestions.length > 0 && (
                <ul className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-card shadow-lg">
                  {suggestions.map((c) => (
                    <li key={`${c.phone}|${c.name}`}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pickCustomer(c)}
                        className="w-full border-b border-slate-100 px-4 py-2.5 text-left last:border-0 active:bg-blue-50"
                      >
                        <p className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <UserRound size={15} className="text-blue-500" /> {c.name}
                        </p>
                        {c.phone && (
                          <p className="flex items-center gap-1.5 text-sm text-slate-500">
                            <Phone size={13} /> {c.phone}
                          </p>
                        )}
                        {c.address && (
                          <p className="flex items-center gap-1.5 truncate text-sm text-slate-500">
                            <MapPin size={13} className="shrink-0" /> <span className="truncate">{c.address}</span>
                          </p>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Field>

          <Field label="Số điện thoại" error={errors.phone} required={false}>
            <input
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={set('phone')}
              className={inputClass(errors.phone)}
            />
          </Field>

          {isDelivery && (
            <Field label="Địa chỉ" error={errors.address}>
              <textarea rows={2} value={form.address} onChange={set('address')} className={inputClass(errors.address)} />
            </Field>
          )}

          <div className="grid grid-cols-2 gap-3">
            <Field label={typeInfo.dateLabel} error={errors.date} required={false}>
              <input type="date" value={form.date} onChange={set('date')} className={inputClass(errors.date)} />
            </Field>
            <Field label={typeInfo.timeLabel} error={errors.time} required={false}>
              <input type="time" value={form.time} onChange={set('time')} className={inputClass(errors.time)} />
            </Field>
          </div>
          {slotWarn && (
            <div className="flex items-start gap-2 rounded-2xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
              <AlertTriangle size={18} className="mt-0.5 shrink-0" />
              <div className="flex-1">
                <p className="font-semibold">
                  Khung {slotWarn.from}–{slotWarn.to} đã có đơn giao{' '}
                  {slotWarn.holders.map((o) => `#${o.number ?? '?'}${o.customer?.name ? ` (${o.customer.name})` : ''}`).join(', ')}.
                </p>
                <p className="mt-0.5">
                  {slotWarn.next
                    ? `Giờ trống gần nhất: ${slotWarn.next}. Vẫn lưu giờ này được nếu bạn muốn.`
                    : 'Quanh giờ này không còn khung trống. Vẫn lưu được nếu bạn muốn.'}
                </p>
                {slotWarn.next && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, time: slotWarn.next }))}
                    className="mt-2 rounded-full bg-amber-600 px-3 py-1.5 text-sm font-semibold text-white active:bg-amber-700"
                  >
                    Dùng {slotWarn.next}
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1 text-sm font-semibold text-slate-700">
              Chọn món <span className="text-red-500">*</span>
            </p>
            {errors.items && <p className="text-sm text-red-600">{errors.items}</p>}
            {lastOrder && (
              <div className="my-2 rounded-2xl bg-blue-50 p-3">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-blue-800">
                  <History size={15} /> Lần trước ({new Date(lastOrder.createdAt).toLocaleDateString('vi-VN')}):
                </p>
                <p className="text-sm text-blue-900">
                  {lastOrder.items.map((i) => `${i.qty}× ${i.name}${i.note ? ` (${i.note})` : ''}`).join(', ')}
                </p>
                <button
                  type="button"
                  onClick={reorder}
                  className="mt-2 w-full rounded-xl bg-blue-500 py-2 text-sm font-semibold text-white active:bg-blue-600"
                >
                  Đặt lại các món này
                </button>
                {reorderMsg && <p className="mt-1.5 text-xs font-semibold text-blue-800">{reorderMsg}</p>}
              </div>
            )}
            <ul className="divide-y divide-slate-100">
              {choices.length === 0 && (
                <li className="py-4 text-center text-sm text-slate-400">
                  Chưa có món nào. Thêm món ở tab "Món ăn".
                </li>
              )}
              {choices.map((m) => {
                const n = qty[m.id] ?? 0;
                return (
                  <li key={m.id} className="py-3">
                    <div className="flex items-center gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-slate-900">{m.name}</p>
                        <p className="text-sm text-slate-500">
                        {formatMoney(priceOf(m))}
                        {qtyStepOf(m) === 0.5 && <span> / {m.portion ?? '1 kg'} · đặt được 0,5 kg</span>}
                      </p>
                      </div>
                      {n > 0 && (
                        <>
                          <button
                            onClick={() => change(m.id, -qtyStepOf(m))}
                            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-700 active:bg-slate-200"
                            aria-label={`Bớt ${m.name}`}
                          >
                            <Minus size={18} />
                          </button>
                          <span className="w-10 text-center text-lg font-bold">{n}</span>
                        </>
                      )}
                      <button
                        onClick={() => change(m.id, qtyStepOf(m))}
                        className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-300 text-slate-900 active:bg-slate-100"
                        aria-label={`Thêm ${m.name}`}
                      >
                        <Plus size={18} />
                      </button>
                    </div>
                    {n > 0 && (
                      <input
                        value={itemNotes[m.id] ?? ''}
                        onChange={(e) => setItemNotes((notes) => ({ ...notes, [m.id]: e.target.value }))}
                        placeholder={`Ghi chú cho ${m.name} (VD: 1 tô không hành)`}
                        aria-label={`Ghi chú ${m.name}`}
                        className="mt-2 w-full rounded-lg border border-red-200 bg-red-50/50 px-3 py-2 text-sm font-medium text-red-600 outline-none placeholder:text-red-300 focus:ring-2 focus:ring-red-100"
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {isDelivery && (
              <Field label="Phí ship ($)" error={errors.shippingFee} required={false}>
                <input
                  inputMode="decimal"
                  value={form.shippingFee}
                  onChange={(e) => {
                    setFeeAuto(false);
                    set('shippingFee')(e);
                  }}
                  placeholder="0"
                  className={inputClass(errors.shippingFee)}
                />
                <span className="mt-1 block text-xs text-slate-500">
                  {zone
                    ? parseMoney(form.shippingFee) === zone.fee
                      ? `Vùng ${zone.name}${feeAuto ? ': tự tính' : ''}`
                      : `Vùng ${zone.name} là ${formatMoney(zone.fee)}`
                    : form.address.trim()
                      ? 'Không nhận ra vùng, nhập phí tay'
                      : 'Tự tính khi nhập địa chỉ'}
                </span>
                {zone && parseMoney(form.shippingFee) !== zone.fee && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      setFeeAuto(true);
                      setForm((f) => ({ ...f, shippingFee: String(zone.fee) }));
                    }}
                    className="text-xs font-semibold text-blue-600"
                  >
                    Dùng phí vùng
                  </button>
                )}
              </Field>
            )}
            <Field label="Giảm giá ($)" error={errors.discount} required={false}>
              <input
                inputMode="decimal"
                value={form.discount}
                onChange={set('discount')}
                placeholder="0"
                className={inputClass(errors.discount)}
              />
            </Field>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-semibold text-red-600">Ghi chú</span>
            <textarea
              rows={2}
              value={form.note}
              onChange={set('note')}
              placeholder="VD: không hành, ít cay…"
              className="w-full rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-base font-medium text-red-600 outline-none placeholder:text-red-300 focus:ring-2 focus:ring-red-100"
            />
          </label>
        </div>

        <div className="border-t border-slate-200 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {(fee > 0 || discount > 0) && (
            <p className="mb-2 text-center text-sm text-slate-500">
              Tiền món {formatMoney(subtotal)}
              {fee > 0 && ` + ship ${formatMoney(fee)}`}
              {discount > 0 && ` − giảm ${formatMoney(discount)}`}
            </p>
          )}
          <button
            onClick={submit}
            className="flex w-full items-center justify-between rounded-2xl bg-blue-500 px-5 py-4 text-base font-semibold text-white active:bg-blue-600"
          >
            <span>
              {order ? 'Lưu thay đổi' : 'Tạo đơn'}
              {count ? ` · ${count} món` : ''}
            </span>
            <span>{formatMoney(total)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
