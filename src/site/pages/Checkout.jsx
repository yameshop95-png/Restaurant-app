import { useEffect, useMemo, useRef, useState } from 'react';
import { Banknote, Check, Clock, Loader2, MessageCircle, Minus, Phone, Plus, ShoppingBag, Truck } from 'lucide-react';
import { DEFAULT_ZONES } from '../../lib/shippingZones';
import { fmtMins, minsOf, slotSettings, slotsBetween } from '../../lib/deliverySlots';
import { qtyStepForName } from '../../lib/qtyStep';
import { formatMoney } from '../format';
import { TEXT } from '../../order/i18n';
import { siteClient, store } from '../client';
import { trackContact, trackOrdered } from '../tracker';
import {
  dateKey,
  defaultPickup,
  earliestReady,
  formatClock,
  formatLead,
  formatPhoneDisplay,
  formatPhoneTel,
  isSaturdayKey,
  parseDateKey,
  slotsForDay,
  timeKey,
} from '../format';
import { checkoutLine, checkoutName, SOCIAL } from '../lib';
import { useSite } from '../ui';
import { joinAddress, suburbOptions } from '../suburbs';

// Trang đặt món: chỉ đặt trước, trả tiền khi nhận. Máy chủ (place_web_order) tự tính lại giá món và phí ship;
// đơn hiện ngay trong app nhận order với nhãn "Online".
const SAVED_KEY = 'order-site.customer';
const DAYS_AHEAD = 14;

const pad = (n) => String(n).padStart(2, '0');

function Stepper({ qty, name, t, onChange, disabled, step = 1 }) {
  return (
    <div className="flex shrink-0 items-center gap-2">
      {qty > 0 && (
        <>
          <button
            onClick={() => onChange(qty - step)}
            aria-label={t.remove(name)}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-800 active:bg-slate-200"
          >
            <Minus size={18} />
          </button>
          <span className="w-10 text-center text-lg font-bold tabular-nums">{qty}</span>
        </>
      )}
      <button
        onClick={() => onChange(qty + step)}
        disabled={disabled}
        aria-label={t.add(name)}
        className={`flex h-10 w-10 items-center justify-center rounded-full ${
          qty > 0
            ? 'bg-blue-500 text-white active:bg-blue-600'
            : 'border border-slate-300 text-slate-900 active:bg-slate-100'
        } disabled:opacity-30`}
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

function Field({ label, error, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold text-slate-700">{label}</span>
      {children}
      {error ? (
        <span className="mt-1 block text-sm text-red-600">{error}</span>
      ) : (
        hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>
      )}
    </label>
  );
}

const inputClass = (error) =>
  `w-full rounded-xl border bg-transparent px-4 py-3 text-base outline-none focus:ring-2 ${
    error ? 'border-red-400 focus:ring-red-100' : 'border-slate-300 focus:border-blue-500 focus:ring-blue-100'
  }`;

export default function Checkout() {
  const { lang, data, loadError, reload: load, cart: qty, setQty: setCartQty, clearCart, mounted } = useSite();
  const t = TEXT[lang];
  const [form, setForm] = useState(() => ({
    type: 'pickup',
    date: '',
    time: '',
    name: '',
    phone: '',
    email: '',
    houseNo: '',
    street: '',
    suburb: '',
    note: '',
    consent: false, // đồng ý nhận tin nhắn; mặc định không tích (Spam Act)
    deliveryDate: '',
    deliverySlot: '', // giờ giao "HH:MM": mỗi khung 15 phút chỉ một đơn giao
    website: '', // ô bẫy chống máy tự gửi, người thật không thấy
  }));
  // Tên / SĐT / địa chỉ lần đặt trước (lưu trên máy khách)
  useEffect(() => {
    if (!mounted) return;
    const s = store.get(SAVED_KEY, {});
    setForm((f) => ({
      ...f,
      name: f.name || s.name || '',
      phone: f.phone || s.phone || '',
      email: f.email || s.email || '',
      houseNo: f.houseNo || s.houseNo || '',
      street: f.street || s.street || '',
      suburb: f.suburb || s.suburb || '',
    }));
  }, [mounted]);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [serverError, setServerError] = useState(null);
  const [done, setDone] = useState(null);
  const checkoutRef = useRef(null);
  // Thanh giỏ hàng dưới đáy chỉ hiện khi nút "Đặt món" chưa nằm trên màn hình
  const submitRef = useRef(null);
  const orderKey = useRef(null); // { sig, key }: mã chống trùng cho lần đặt đang gửi
  const [checkoutVisible, setCheckoutVisible] = useState(false);
  useEffect(() => {
    const el = submitRef.current;
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([e]) => setCheckoutVisible(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  });

  const shop = data?.shop ?? {};
  const menu = data?.menu ?? [];
  const web = shop.webOrdering ?? {};
  const lead = Number.isFinite(Number(web.leadMinutes)) ? Number(web.leadMinutes) : 30;
  // Giao hàng chỉ một buổi mỗi tuần (mặc định sáng thứ 7), hạn chót hôm trước lúc deliveryCutoff
  const dDay = Number.isInteger(Number(web.deliveryDay)) ? Number(web.deliveryDay) : 6;
  const dStart = web.deliveryStart || '08:00';
  const dEnd = web.deliveryEnd || '12:00';
  const dCut = web.deliveryCutoff || '20:00';
  const zones = shop.shippingZones ?? DEFAULT_ZONES;
  const closed = web.enabled === false;
  const closedDates = useMemo(() => (Array.isArray(web.closedDates) ? web.closedDates : []), [web.closedDates]);

  // Mặc định thứ 7 từ 6:00. Khung đến lấy chỉ từ 6:00 đến 21:00.
  const pickupDefault = useMemo(() => defaultPickup(new Date(), lead, closedDates), [lead, closedDates, data]);
  useEffect(() => {
    if (!data) return;
    setForm((f) => (f.date ? f : { ...f, date: dateKey(pickupDefault), time: timeKey(pickupDefault) }));
  }, [data, pickupDefault]);

  // 2 ngày giao gần nhất còn trước hạn chót
  const deliveryDays = useMemo(() => {
    const out = [];
    const now = new Date();
    const [ch, cm] = dCut.split(':').map(Number);
    for (let i = 0; i < 22 && out.length < 2; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      if (d.getDay() !== dDay || closedDates.includes(dateKey(d))) continue;
      const cutoff = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, ch, cm);
      if (now < cutoff)
        out.push({ key: dateKey(d), label: `${t.weekdays[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}` });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dDay, dCut, t, data, closedDates]);
  useEffect(() => {
    if (deliveryDays.length && !deliveryDays.some((d) => d.key === form.deliveryDate)) {
      setForm((f) => ({ ...f, deliveryDate: deliveryDays[0].key }));
    }
  }, [deliveryDays, form.deliveryDate]);

  // Khung giờ ship: hỏi máy chủ khung nào của ngày giao đã có đơn, chỉ cho chọn giờ còn trống.
  // Máy chủ kiểm tra lại lúc tạo đơn, nên hai khách bấm cùng lúc cũng không trùng được.
  const [slotInfo, setSlotInfo] = useState(null); // { day, minutes, full: Set<phút> }
  const loadSlots = async (day) => {
    if (!day) return;
    const { data: r, error } = await siteClient().rpc('delivery_slots', { p_day: day });
    const minutes = Number(r?.slotMinutes) || slotSettings(web).minutes;
    // Không hỏi được máy chủ: vẫn cho chọn mọi giờ, máy chủ sẽ báo nếu khung đã có người
    const full = new Set(!error && Array.isArray(r?.full) ? r.full.map(minsOf) : []);
    setSlotInfo({ day, minutes, full });
  };
  useEffect(() => {
    if (form.type === 'delivery' && form.deliveryDate) loadSlots(form.deliveryDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.type, form.deliveryDate, data]);
  const slotMinutes = slotInfo?.minutes ?? slotSettings(web).minutes;
  const freeSlots = useMemo(() => {
    if (!slotInfo || slotInfo.day !== form.deliveryDate) return [];
    return slotsBetween(dStart, dEnd, slotMinutes)
      .filter((m) => !slotInfo.full.has(m))
      .map(fmtMins);
  }, [slotInfo, form.deliveryDate, dStart, dEnd, slotMinutes]);
  useEffect(() => {
    if (!slotInfo || slotInfo.day !== form.deliveryDate) return;
    if (!freeSlots.includes(form.deliverySlot)) setForm((f) => ({ ...f, deliverySlot: freeSlots[0] ?? '' }));
  }, [freeSlots, slotInfo, form.deliveryDate, form.deliverySlot]);

  // Đã quá hạn đặt online cho ngày giao sắp tới (từ hạn chót đến hết giờ giao): báo khách gọi hoặc nhắn tin cho quán
  const pastCutoff = useMemo(() => {
    const now = new Date();
    const [ch, cm] = dCut.split(':').map(Number);
    const [eh, em] = dEnd.split(':').map(Number);
    for (let i = 0; i < 8; i++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
      if (d.getDay() !== dDay || closedDates.includes(dateKey(d))) continue;
      const cutoff = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, ch, cm);
      const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), eh, em);
      return now >= cutoff && now < end;
    }
    return false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dDay, dCut, dEnd, data, closedDates]);

  const days = useMemo(() => {
    const earliest = earliestReady(new Date(), lead);
    const out = [];
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    for (let i = 0; i < DAYS_AHEAD; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      if (!slotsForDay(d, earliest).length || closedDates.includes(dateKey(d))) continue;
      const when = `${t.weekdays[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
      out.push({ key: dateKey(d), label: d.getDay() === 6 ? when : `${when} · ${t.byRequest}` });
    }
    return out;
  }, [lang, t, lead, data, closedDates]);
  // Ngày đang chọn vừa thành ngày nghỉ: chuyển sang ngày gần nhất còn nhận
  useEffect(() => {
    if (days.length && form.date && !days.some((d) => d.key === form.date)) {
      setForm((f) => ({ ...f, date: days[0].key }));
    }
  }, [days, form.date]);

  const pickupSlots = useMemo(() => {
    if (!form.date) return [];
    return slotsForDay(parseDateKey(form.date), earliestReady(new Date(), lead));
  }, [form.date, lead, data]);
  useEffect(() => {
    if (!pickupSlots.length || pickupSlots.includes(form.time)) return;
    setForm((f) => ({ ...f, time: pickupSlots[0] }));
  }, [pickupSlots, form.time]);

  const items = menu.filter((m) => qty[m.id] > 0).map((m) => ({ ...m, price: Number(m.price), qty: qty[m.id] }));
  // Gợi ý "Khách hay mua kèm" (chủ quán bật ở tab Báo cáo của app): món hay đi cùng món đang có trong giỏ, chưa có trong giỏ
  const pairs = web.pairs ?? {};
  const suggestions = [...new Set(items.flatMap((i) => pairs[i.id] ?? []))]
    .map((id) => menu.find((m) => m.id === id))
    .filter((m) => m && m.available !== false && !(qty[m.id] > 0))
    .slice(0, 3);
  const count = items.reduce((s, i) => s + i.qty, 0);
  const subtotal = items.reduce((s, i) => s + i.qty * i.price, 0);
  const isDelivery = form.type === 'delivery';
  const suburbs = useMemo(() => suburbOptions(zones), [zones]);
  const address = joinAddress(form, suburbs);
  const zone = isDelivery ? (suburbs.find((o) => o.key === form.suburb)?.zone ?? null) : null;
  const fee = zone ? Number(zone.fee) || 0 : 0;
  const total = subtotal + fee;
  const due = isDelivery
    ? form.deliveryDate && form.deliverySlot
      ? new Date(`${form.deliveryDate}T${form.deliverySlot}`)
      : null
    : form.date && form.time
      ? new Date(`${form.date}T${form.time}`)
      : null;

  const errors = {};
  if (!form.name.trim()) errors.name = t.errName;
  if (!form.phone.trim()) errors.phone = t.errPhoneEmpty ?? t.errPhone;
  else if (form.phone.replace(/\D/g, '').length < 8) errors.phone = t.errPhone;
  if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) errors.email = t.errEmail;
  if (isDelivery && !form.houseNo.trim()) errors.houseNo = t.errHouseNo;
  if (isDelivery && form.street.trim().length < 2) errors.street = t.errStreet;
  if (isDelivery && !zone) errors.suburb = t.errSuburb;
  const leadLabel = formatLead(lead, lang);
  const pickupTooSoon = !isDelivery && (!due || due.getTime() < earliestReady(new Date(), lead).getTime());
  const pickupBeforeOpen = !isDelivery && due && due.getHours() < 6;
  const slotsLoaded = !!slotInfo && slotInfo.day === form.deliveryDate;
  if (isDelivery ? !due : pickupTooSoon || pickupBeforeOpen)
    errors.time = isDelivery
      ? !form.deliveryDate
        ? t.errors.cutoff
        : slotsLoaded && !freeSlots.length
          ? t.errors.slots_full
          : t.errSlot
      : t.errTime(leadLabel);
  if (!isDelivery && due && !isSaturdayKey(form.date) && !form.note.trim()) errors.note = t.errPickupNote;
  if (!count) errors.items = t.errItems;
  const shown = submitted ? errors : {};

  const set = (key) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
    if (key === 'name' || key === 'phone' || key === 'email') trackContact({ ...form, [key]: value });
  };
  const setItem = (id, n) => setCartQty(id, n);

  const submit = async () => {
    setSubmitted(true);
    setServerError(null);
    if (Object.keys(errors).length) {
      checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (form.website) return; // bẫy chống spam
    setSending(true);
    const payload = {
      type: form.type,
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: isDelivery ? address : '',
      note: form.note.trim(),
      deliverAt: due.toISOString(),
      // Đơn giao hàng có thêm giờ CUỐI khung ship (7:00 → 7:15). Máy chủ
      // (place_web_order) tự tính lại — giá trị ở đây chỉ để khớp bản ghi trả về.
      deliverBy: isDelivery && due ? new Date(due.getTime() + slotMinutes * 60000).toISOString() : undefined,
      items: items.map((i) => ({ id: i.id, qty: i.qty })),
      lang, // để quán nhắn tin xác nhận đúng ngôn ngữ khách dùng
      marketingConsent: form.consent,
    };
    // Mã đơn tạm: giữ nguyên khi bấm Đặt lại với cùng nội dung (mạng chập chờn), để máy chủ không tạo 2 đơn
    const sig = JSON.stringify(payload);
    if (!orderKey.current || orderKey.current.sig !== sig) {
      orderKey.current = { sig, key: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}` };
    }
    payload.clientKey = orderKey.current.key;
    const { data: res, error } = await siteClient().rpc('place_web_order', { payload });
    setSending(false);
    if (error) return setServerError(t.errors.network);
    if (res?.error) {
      const msg = t.errors[res.error];
      if (res.error === 'time') return setServerError(t.errTime(res.leadMinutes ?? lead));
      if (res.error === 'slot_taken') {
        // Khách khác vừa lấy khung này: tải lại giờ trống, chọn sẵn khung gần nhất
        await loadSlots(form.deliveryDate);
        if (res.next) setForm((f) => ({ ...f, deliverySlot: res.next }));
        return setServerError(res.next ? t.errors.slot_taken(formatClock(res.next, lang)) : t.errors.slots_full);
      }
      if (res.error === 'cutoff' || res.error === 'delivery_day' || res.error === 'closed_date') load();
      if (res.error === 'unavailable') {
        load();
        return setServerError(t.errors.unavailable(res.item));
      }
      return setServerError(typeof msg === 'string' ? msg : t.errors.other);
    }
    store.set(SAVED_KEY, {
      name: payload.name,
      phone: payload.phone,
      email: form.email.trim(),
      houseNo: form.houseNo.trim(),
      street: form.street.trim(),
      suburb: form.suburb,
    });
    orderKey.current = null;
    trackOrdered(res.number);
    setDone({ ...res, type: form.type, items, when: due });
    clearCart();
    window.scrollTo({ top: 0 });
  };

  const page = 'px-4 pb-32 pt-6 sm:px-6 lg:pb-12';

  if (loadError) {
    return (
      <div className={`${page} flex flex-col items-center justify-center gap-3 text-center`}>
        <p className="text-slate-700">{t.loadError}</p>
        <button onClick={load} className="rounded-xl bg-blue-500 px-5 py-3 font-semibold text-white">
          {t.retry}
        </button>
      </div>
    );
  }
  if (!data || !mounted) {
    return (
      <div className={`${page} flex items-center justify-center`}>
        <Loader2 className="animate-spin text-slate-500" />
      </div>
    );
  }

  if (done) {
    const dm = `${pad(done.when.getDate())}/${pad(done.when.getMonth() + 1)}`;
    const when =
      done.type === 'delivery'
        ? `${t.weekdays[done.when.getDay()]} ${dm} (${formatClock(dStart, lang)}–${formatClock(dEnd, lang)})`
        : `${lang === 'vi' ? 'lúc' : 'at'} ${formatClock(timeKey(done.when), lang)} ${dm}`;
    return (
      <div className={page}>
        <div className="mx-auto max-w-xl space-y-5">
          <section className="space-y-4 rounded-3xl border border-slate-200 bg-card p-6 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Check size={30} />
            </div>
            <h2 className="font-serif text-3xl font-bold text-ink">{t.doneTitle}</h2>
            <p className="text-3xl font-bold text-gold">{t.doneNumber(done.number)}</p>
            <p className="font-semibold text-slate-800">{t.doneWhen(done.type, when)}</p>
            <ul className="space-y-1 border-y border-slate-200 py-3 text-left text-[15px]">
              {done.items.map((i) => (
                <li key={i.id} className="flex justify-between gap-3">
                  <span>
                    <b>{i.qty} ×</b> {checkoutName(i, lang)}
                  </span>
                  <span className="text-slate-500">{formatMoney(i.qty * i.price)}</span>
                </li>
              ))}
              {done.type === 'delivery' && (
                <li className="flex justify-between gap-3 text-slate-500">
                  <span>{t.shipping}</span>
                  <span>{formatMoney(Number(done.fee))}</span>
                </li>
              )}
              <li className="flex justify-between gap-3 pt-1 text-lg font-bold">
                <span>{t.total}</span>
                <span>{formatMoney(Number(done.total))}</span>
              </li>
            </ul>
            <p className="text-slate-700">{t.donePay(formatMoney(Number(done.total)))}</p>
            <p className="text-sm text-slate-500">{t.doneCall}</p>
            <button
              onClick={() => {
                setDone(null);
                setSubmitted(false);
                setForm((f) => ({ ...f, date: '', time: '', note: '' }));
                load();
              }}
              className="w-full rounded-xl border border-slate-300 py-3 font-semibold text-slate-800 active:bg-slate-100"
            >
              {t.newOrder}
            </button>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className={page}>
      <div className="mx-auto max-w-6xl space-y-5">
        <h1 className="font-serif text-4xl font-bold text-ink">{t.title}</h1>

        <div className="flex flex-wrap gap-2 text-sm">
          <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-slate-800">
            <ShoppingBag size={15} className="shrink-0" /> {t.pickupRule(leadLabel)}
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-slate-800">
            <Truck size={15} className="shrink-0" />{' '}
            {t.deliveryRule(
              t.weekdays[dDay],
              formatClock(dStart, lang),
              formatClock(dEnd, lang),
              t.weekdays[(dDay + 6) % 7],
              formatClock(dCut, lang),
            )}
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-slate-800">
            <Banknote size={15} /> {t.payOnPickup}
          </span>
        </div>

        {!closed && pastCutoff && shop.shopPhone && (
          <div className="mb-5 rounded-2xl border border-blue-200 bg-blue-50 px-5 py-4 text-slate-800">
            <p className="leading-relaxed">{t.afterCutoff(t.weekdays[dDay], formatClock(dCut, lang))}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <a
                href={`tel:${formatPhoneTel(shop.shopPhone)}`}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-500 px-4 py-2.5 font-semibold text-white"
              >
                <Phone size={18} /> {t.callUs} {formatPhoneDisplay(shop.shopPhone)}
              </a>
              <a
                href={`sms:${formatPhoneTel(shop.shopPhone)}`}
                className="inline-flex items-center gap-2 rounded-xl border border-blue-300 px-4 py-2.5 font-semibold text-blue-700"
              >
                {t.textUs}
              </a>
            </div>
          </div>
        )}

        {closed ? (
          <section className="rounded-3xl border border-slate-200 bg-card p-6 text-center">
            <h2 className="text-xl font-bold text-slate-900">{t.closedTitle}</h2>
            <p className="mt-2 text-slate-600">{t.errors.closed}</p>
            {shop.shopPhone && (
              <a
                href={`tel:${formatPhoneTel(shop.shopPhone)}`}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-blue-500 px-5 py-3 font-semibold text-white"
              >
                <Phone size={18} /> {t.callUs} {formatPhoneDisplay(shop.shopPhone)}
              </a>
            )}
          </section>
        ) : (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start">
            {/* Thực đơn */}
            <section className="min-w-0">
              <h2 className="mb-3 text-lg font-bold text-slate-900">{t.menu}</h2>
              {menu.length === 0 ? (
                <p className="rounded-3xl border border-slate-200 bg-card px-5 py-10 text-center text-slate-500">
                  {t.emptyMenu}
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 overflow-hidden rounded-3xl border border-slate-200 bg-card">
                  {menu.map((m) => {
                    const out = m.available === false;
                    const label = out ? checkoutName(m, lang) : checkoutLine(m, lang);
                    return (
                      <li key={m.id} className={`flex items-center gap-3 px-4 py-3.5 ${out ? 'opacity-50' : ''}`}>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-slate-900">{label}</p>
                          {out && <p className="text-sm text-slate-500">{t.soldOut}</p>}
                        </div>
                        {!out && (
                          <Stepper
                            qty={qty[m.id] ?? 0}
                            name={checkoutName(m, lang)}
                            t={t}
                            step={qtyStepForName(m.name)}
                            onChange={(n) => setItem(m.id, n)}
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {shown.items && <p className="mt-2 text-sm text-red-600">{shown.items}</p>}
            </section>

            {/* Thông tin nhận món + tổng tiền */}
            <section
              ref={checkoutRef}
              className="min-w-0 scroll-mt-4 space-y-4 rounded-3xl border border-slate-200 bg-card p-5 lg:sticky lg:top-4"
            >
              <h2 className="text-lg font-bold text-slate-900">{t.yourOrder}</h2>

              <div className="grid grid-cols-2 gap-2">
                {[
                  ['pickup', t.pickup, ShoppingBag],
                  ['delivery', t.delivery, Truck],
                ].map(([id, label, Icon]) => (
                  <button
                    key={id}
                    onClick={() => setForm((f) => ({ ...f, type: id }))}
                    aria-pressed={form.type === id}
                    className={`flex items-center justify-center gap-2 rounded-xl py-3 font-semibold ${
                      form.type === id ? 'bg-blue-500 text-white' : 'border border-slate-300 text-slate-800'
                    }`}
                  >
                    <Icon size={18} /> {label}
                  </button>
                ))}
              </div>

              {isDelivery ? (
                <>
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t.deliveryDay} hint={t.deliveryWindow(formatClock(dStart, lang), formatClock(dEnd, lang))}>
                    <select
                      id="order-delivery-date"
                      value={form.deliveryDate}
                      onChange={set('deliveryDate')}
                      className={inputClass(false)}
                    >
                      {deliveryDays.map((d) => (
                        <option key={d.key} value={d.key} className="bg-card">
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  {/* Mỗi khung 15 phút chỉ một đơn giao: chỉ hiện giờ còn trống */}
                  <Field label={t.deliveryTime} error={shown.time} hint={t.deliverySlotHint(slotMinutes)}>
                    <select
                      id="order-delivery-slot"
                      value={form.deliverySlot}
                      onChange={set('deliverySlot')}
                      disabled={!freeSlots.length}
                      className={inputClass(shown.time)}
                    >
                      {!freeSlots.length && <option value="">{slotsLoaded ? t.noSlots : '…'}</option>}
                      {freeSlots.map((x) => (
                        <option key={x} value={x} className="bg-card">
                          {formatClock(x, lang)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                {/* Nhắc khách giờ giao chỉ là dự kiến (ý Paul 24/11): lộ trình xếp theo khu vực nên không đúng từng phút */}
                <div className="flex gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
                  <Clock size={17} className="mt-0.5 shrink-0" />
                  <p>
                    {t.deliveryTimeNote}{' '}
                    <a
                      href={SOCIAL.messenger || SOCIAL.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline underline-offset-2"
                    >
                      <MessageCircle size={14} /> {t.deliveryTimeMsg}
                    </a>
                  </p>
                </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label={t.date}>
                    <select id="order-date" value={form.date} onChange={set('date')} className={inputClass(false)}>
                      {days.map((d) => (
                        <option key={d.key} value={d.key} className="bg-card">
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label={t.pickupTime} error={shown.time} hint={t.pickupHint}>
                    <select id="order-time" value={form.time} onChange={set('time')} className={inputClass(shown.time)}>
                      {pickupSlots.map((slot) => (
                        <option key={slot} value={slot} className="bg-card">
                          {formatClock(slot, lang)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              )}

              <Field label={t.name} error={shown.name}>
                <input
                  id="order-name"
                  autoComplete="name"
                  value={form.name}
                  onChange={set('name')}
                  className={inputClass(shown.name)}
                />
              </Field>
              <Field label={t.phone} error={shown.phone}>
                <input
                  id="order-phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={set('phone')}
                  className={inputClass(shown.phone)}
                />
              </Field>
              <Field label={t.email} error={shown.email}>
                <input
                  id="order-email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={set('email')}
                  className={inputClass(shown.email)}
                />
              </Field>
              <p className="-mt-1 text-xs text-slate-500">{t.privacyNote}</p>
              <label className="flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-3 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.consent}
                  onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-blue-500"
                />
                <span>{t.consent}</span>
              </label>
              {isDelivery && (
                <fieldset className="space-y-3">
                  <legend className="mb-1 text-sm font-semibold text-slate-700">{t.address}</legend>
                  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3">
                    <Field label={t.houseNo} error={shown.houseNo}>
                      <input
                        id="order-house"
                        autoComplete="address-line1"
                        value={form.houseNo}
                        onChange={set('houseNo')}
                        placeholder="12"
                        className={inputClass(shown.houseNo)}
                      />
                    </Field>
                    <Field label={t.street} error={shown.street}>
                      <input
                        id="order-street"
                        autoComplete="address-line2"
                        value={form.street}
                        onChange={set('street')}
                        placeholder="Kiewa St"
                        className={inputClass(shown.street)}
                      />
                    </Field>
                  </div>
                  <Field
                    label={t.suburb}
                    error={shown.suburb}
                    hint={zone ? `${t.zoneFee(zone.name)}: ${t.shipping} ${formatMoney(fee)}` : t.suburbHint}
                  >
                    <select
                      id="order-suburb"
                      value={form.suburb}
                      onChange={set('suburb')}
                      className={inputClass(shown.suburb)}
                    >
                      <option value="">{t.suburbPick}</option>
                      {suburbs.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label} · {formatMoney(Number(o.zone.fee) || 0)}
                        </option>
                      ))}
                    </select>
                  </Field>
                </fieldset>
              )}
              {isDelivery && (
                <details className="text-xs text-slate-500">
                  <summary className="cursor-pointer">{t.zones}</summary>
                  <ul className="mt-1 space-y-0.5">
                    {zones.map((z) => (
                      <li key={z.id}>
                        {z.name}: {formatMoney(Number(z.fee) || 0)}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <Field label={t.note} error={shown.note}>
                <textarea
                  id="order-note"
                  rows={2}
                  maxLength={300}
                  value={form.note}
                  onChange={set('note')}
                  placeholder={t.notePlaceholder}
                  className={inputClass(shown.note)}
                />
              </Field>
              {/* Ô bẫy: ẩn với người dùng */}
              <input
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={form.website}
                onChange={set('website')}
                className="absolute -left-[9999px] h-0 w-0 opacity-0"
                name="website"
              />

              <div className="space-y-1 border-t border-slate-200 pt-3 text-[15px]">
                {items.length === 0 ? (
                  <p className="text-slate-500">{t.noItems}</p>
                ) : (
                  items.map((i) => (
                    <p key={i.id} className="flex justify-between gap-3">
                      <span className="min-w-0">
                        <b>{i.qty} ×</b> {checkoutName(i, lang)}
                      </span>
                      <span className="shrink-0 text-slate-500">{formatMoney(i.qty * i.price)}</span>
                    </p>
                  ))
                )}
                {suggestions.length > 0 && (
                  <div className="py-2" data-testid="pairs">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t.pairsTitle}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {suggestions.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCartQty(m.id, qtyStepForName(m.name))}
                          className="rounded-full border border-blue-500 px-3 py-1.5 text-sm font-semibold text-blue-500 active:bg-blue-50"
                        >
                          + {checkoutName(m, lang)} · {formatMoney(Number(m.price))}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {isDelivery && (
                  <p className="flex justify-between gap-3 text-slate-500">
                    <span>{t.shipping}</span>
                    <span>{zone ? formatMoney(fee) : '—'}</span>
                  </p>
                )}
                <p className="flex justify-between gap-3 pt-1 text-xl font-bold text-slate-900">
                  <span>{t.total}</span>
                  <span>{formatMoney(total)}</span>
                </p>
                <p className="text-xs text-slate-500">{t.payOnPickup}</p>
              </div>

              {serverError && (
                <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600">{serverError}</p>
              )}
              <button
                ref={submitRef}
                onClick={submit}
                disabled={sending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-500 py-4 text-base font-bold text-white active:bg-blue-600 disabled:opacity-60"
              >
                {sending ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> {t.sending}
                  </>
                ) : (
                  t.submit(formatMoney(total))
                )}
              </button>
            </section>
          </div>
        )}
      </div>

      {/* Điện thoại: thanh giỏ hàng dưới đáy, bấm để xuống phần đặt */}
      {!closed && count > 0 && !checkoutVisible && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-card/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur lg:hidden">
          <button
            onClick={() => checkoutRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="flex w-full items-center justify-between rounded-xl bg-blue-500 px-5 py-3.5 font-bold text-white active:bg-blue-600"
          >
            <span>{t.items(count)}</span>
            <span>
              {t.viewOrder} · {formatMoney(total)}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
