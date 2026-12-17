// Bộ não của bot Messenger: nhận một tin của khách + trạng thái cuộc trò chuyện, trả lời gì và trạng thái mới.
// Không gọi mạng trực tiếp (đặt đơn / AI đi qua deps) để chạy thử được bằng tests/messenger-bot.
//
// Thứ tự một đơn: chọn món → đến lấy / giao → giờ (hoặc địa chỉ) → tên → SĐT → ghi chú → khách bấm Xác nhận.
// Chỉ khi khách bấm "Xác nhận đặt" mới tạo đơn (gọi place_web_order như website), đơn hiện trong app quán.
import { T } from './i18n.js';
import { buildIndex, intentOf, isQuestion, langOf, norm, parseItems } from './parse.js';
import { fmtMins, minsOf as slotMins, nearestFree, slotSettings, slotsBetween, slotStart } from '../lib/deliverySlots.js';
import { addDaysKey, dowOfKey, localParts, minsOf, nextDelivery, nextPickupDay, parseWhen, PICKUP_CLOSE, PICKUP_OPEN, webSettings, zonedToDate } from './time.js';
import { DEFAULT_ZONES, matchZone } from './zones.js';

export const DEFAULT_SLOTS = ['07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '14:00', '16:00', '18:00'];
export const MAX_QTY = 50;

export function newState() {
  return { stage: 'idle', cart: [], lang: null, seen: [] };
}

const P = {
  START: 'START',
  MENU: 'MENU',
  ORDER: 'ORDER',
  INFO: 'INFO',
  HUMAN: 'HUMAN',
  DONE: 'DONE',
  CLEAR: 'CLEAR',
  PICKUP: 'TYPE_PICKUP',
  DELIVERY: 'TYPE_DELIVERY',
  OTHER_TIME: 'TIME_OTHER',
  NAME_PROFILE: 'NAME_PROFILE',
  NAME_SAVED: 'NAME_SAVED',
  PHONE_SAVED: 'PHONE_SAVED',
  ADDR_SAVED: 'ADDR_SAVED',
  NO_NOTE: 'NOTE_NONE',
  CONFIRM: 'CONFIRM',
  EDIT: 'EDIT',
  CANCEL: 'CANCEL',
};
export const PAYLOADS = P;
// Nút luôn bấm được (menu cố định của Page). Bấm khi bot đang tạm dừng thì bot chạy lại.
const GLOBAL = new Set([P.START, P.MENU, P.ORDER, P.INFO]);

const short = (s, n = 20) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const round2 = (n) => Math.round(n * 100) / 100;

export async function handle({ state, input, shop = {}, menu = [], dishes = [], now = new Date(), config = {}, deps = {} }) {
  const s = { ...newState(), ...(state ?? {}) };
  s.cart = [...(s.cart ?? [])];
  s.seen = [...(s.seen ?? [])];
  const out = [];

  // Meta có thể gửi lại cùng một tin (khi máy chủ trả lời chậm): bỏ qua tin đã xử lý
  if (input.mid) {
    if (s.seen.includes(input.mid)) return { state: s, out };
    s.seen = [...s.seen, input.mid].slice(-20);
  }

  if (input.profileName) s.profileName = String(input.profileName).slice(0, 80);
  const text = String(input.text ?? '').trim();
  if (text) {
    const guess = langOf(text, s.lang ?? config.defaultLang ?? 'vi');
    if (!s.lang || text.split(/\s+/).length >= 2) s.lang = guess;
  }
  const lang = s.lang ?? config.defaultLang ?? 'vi';
  const t = T[lang] ?? T.vi;
  const say = (msg, quick) => out.push(quick?.length ? { text: msg, quick: quick.slice(0, 13) } : { text: msg });

  // Nhân viên đang trả lời tay (hoặc khách xin gặp người thật): bot im lặng tới hết giờ tạm dừng
  if (s.pausedUntil && new Date(s.pausedUntil).getTime() > now.getTime()) {
    if (!(input.payload && GLOBAL.has(input.payload))) return { state: s, out };
    s.pausedUntil = null;
  }

  const web = webSettings(shop);
  const zones = Array.isArray(shop.shippingZones) && shop.shippingZones.length ? shop.shippingZones : DEFAULT_ZONES;
  const byId = new Map(menu.map((m) => [m.id, m]));
  const slots = config.pickupSlots?.length ? config.pickupSlots : DEFAULT_SLOTS;
  const mainQuick = () => [
    { title: t.btnMenu, payload: P.MENU },
    { title: t.btnOrder, payload: P.ORDER },
    { title: t.btnInfo, payload: P.INFO },
    { title: t.btnHuman, payload: P.HUMAN },
  ];
  const orderQuick = () => [
    { title: t.btnDone, payload: P.DONE },
    { title: t.btnMenu, payload: P.MENU },
    { title: t.btnClear, payload: P.CLEAR },
    { title: t.btnHuman, payload: P.HUMAN },
  ];

  // ---------------- các bước ----------------
  const cartLines = () => {
    let sum = 0;
    const lines = [];
    for (const c of s.cart) {
      const m = byId.get(c.id);
      if (!m) continue;
      const line = round2(Number(m.price) * c.qty);
      sum += line;
      lines.push(t.line(c.qty, m.name, line));
    }
    return { lines: lines.join('\n'), sum: round2(sum) };
  };

  const sendMenu = () => {
    if (!menu.length) return say(t.menuEmpty, mainQuick());
    const ok = menu.filter((m) => m.available !== false);
    const gone = menu.filter((m) => m.available === false).map((m) => m.name);
    const lines = ok.map((m) => t.priceLine(m.name, m.price, m.portion, true));
    const chunks = [];
    let cur = t.menuTitle;
    for (const l of lines) {
      if ((cur + '\n' + l).length > 1800) {
        chunks.push(cur);
        cur = l;
      } else cur += '\n' + l;
    }
    if (gone.length) cur += '\n\n' + t.soldOut(gone);
    if (config.siteUrl) cur += `\n\n${t.btnWeb}: ${config.siteUrl}`;
    chunks.push(cur);
    chunks.slice(0, -1).forEach((c) => say(c));
    say(chunks.at(-1));
    say(t.howToOrder, s.cart.length ? orderQuick() : [{ title: t.btnInfo, payload: P.INFO }, { title: t.btnHuman, payload: P.HUMAN }]);
    if (s.stage === 'idle') s.stage = 'ordering';
  };

  const sendInfo = () => {
    const d = nextDelivery(now, web);
    const deliveryText = d
      ? `${t.day(d.key, dowOfKey(d.key))}, ${t.time(d.start)}–${t.time(d.end)}`
      : null;
    const zoneText = zones.map((z) => `${z.name} ${t.money(Number(z.fee) || 0)}`).join(', ');
    say(t.info({ delivery: deliveryText, zones: zoneText, lead: web.leadMinutes, address: shop.shopAddress }), mainQuick());
  };

  const handoff = (msg) => {
    s.pausedUntil = new Date(now.getTime() + (config.pauseHours ?? 12) * 3600000).toISOString();
    s.handoffAt = now.toISOString();
    say(msg);
  };

  const showCart = () => {
    const { lines, sum } = cartLines();
    if (!lines) return say(t.cartEmpty, mainQuick());
    say(t.added(lines, sum), orderQuick());
  };

  // Thêm món vào giỏ (đã kiểm tra còn / hết, số lượng)
  const addItems = (items) => {
    let changed = false;
    for (const it of items) {
      const m = byId.get(it.id);
      if (!m) continue;
      if (m.available === false) {
        say(t.unavailable(m.name));
        continue;
      }
      const halfOk = /kg|ký|ky\b/i.test(String(m.portion ?? ''));
      if (!Number.isInteger(it.qty) && !(halfOk && Number.isInteger(it.qty * 2))) {
        say(t.badQty(m.name));
        continue;
      }
      if (it.qty <= 0) continue;
      const prev = s.cart.find((c) => c.id === it.id);
      const next = (prev?.qty ?? 0) + it.qty;
      if (next > MAX_QTY) {
        say(t.tooMuch);
        continue;
      }
      if (prev) prev.qty = next;
      else s.cart.push({ id: it.id, qty: it.qty });
      changed = true;
    }
    if (changed) {
      s.stage = 'ordering';
      showCart();
    }
    return changed;
  };

  const goCheckout = () => {
    // Bỏ món vừa hết khỏi giỏ
    const gone = s.cart.filter((c) => byId.get(c.id)?.available === false || !byId.get(c.id));
    for (const g of gone) say(t.unavailable(byId.get(g.id)?.name ?? '?'));
    s.cart = s.cart.filter((c) => !gone.includes(c));
    if (!s.cart.length) {
      s.stage = 'ordering';
      return say(t.cartEmpty, mainQuick());
    }
    s.stage = 'type';
    const d = nextDelivery(now, web);
    const quick = [{ title: t.btnPickup, payload: P.PICKUP }];
    if (d) quick.push({ title: t.btnDelivery, payload: P.DELIVERY });
    quick.push({ title: t.btnEdit, payload: P.EDIT });
    say(t.askType, quick);
  };

  const askPickupTime = () => {
    s.type = 'pickup';
    s.address = '';
    s.fee = 0;
    const day = nextPickupDay(now, web, slots);
    if (!day) {
      s.stage = 'time_typed';
      say(t.noPickup, [{ title: t.btnHuman, payload: P.HUMAN }]);
      return;
    }
    s.stage = 'time';
    s.pickupDay = day.key;
    const quick = day.times.map((x) => ({ title: t.time(x), payload: `TIME:${day.key}T${x}` }));
    quick.splice(12);
    quick.push({ title: t.btnOtherTime, payload: P.OTHER_TIME });
    say(t.askTime(t.day(day.key, 6)), quick);
  };

  const setPickupTime = (key, time) => {
    const due = zonedToDate(key, time);
    const mins = minsOf(time);
    if (web.closedDates.includes(key)) {
      say(t.closedDay);
      return false;
    }
    if (due.getTime() < now.getTime() + (web.leadMinutes - 2) * 60000 || mins < minsOf(PICKUP_OPEN) || mins > minsOf(PICKUP_CLOSE)) {
      say(t.tooSoon(web.leadMinutes));
      return false;
    }
    if (due.getTime() > now.getTime() + 14 * 86400000) {
      say(t.tooFar);
      return false;
    }
    s.type = 'pickup';
    s.deliverAt = due.toISOString();
    s.when = `${t.day(key, dowOfKey(key))}, ${t.time(time)}`;
    s.autoNote = '';
    if (dowOfKey(key) !== 6) {
      say(t.notSaturday);
      s.autoNote = `Khách muốn lấy ${T.vi.day(key, dowOfKey(key))} lúc ${T.vi.time(time)} (không phải thứ 7)`;
    }
    askName();
    return true;
  };

  const askDelivery = () => {
    const d = nextDelivery(now, web);
    if (!d) {
      s.stage = 'type';
      return say(t.noDelivery, [{ title: t.btnPickup, payload: P.PICKUP }, { title: t.btnHuman, payload: P.HUMAN }]);
    }
    s.type = 'delivery';
    s.deliverAt = null; // chọn khung giờ ship sau khi có địa chỉ
    s.slotDay = d.key;
    s.when = '';
    s.autoNote = '';
    s.stage = 'address';
    say(t.deliveryWhen(t.day(d.key, dowOfKey(d.key)), d.start, d.end, t.day(d.cutoffKey, dowOfKey(d.cutoffKey)), web.deliveryCutoff));
    const quick = s.savedAddress ? [{ title: short(s.savedAddress), payload: P.ADDR_SAVED }] : [];
    quick.push({ title: t.btnPickupInstead, payload: P.PICKUP });
    say(t.askAddress, quick);
  };

  // Khung giờ ship: mỗi khung (mặc định 15 phút) chỉ một đơn giao. Hỏi máy chủ các khung
  // đã đầy rồi chỉ đưa khách giờ còn trống. Máy chủ kiểm tra lại lúc tạo đơn.
  const slotPlan = async () => {
    const d = nextDelivery(now, web);
    if (!d) return null;
    let info = null;
    try {
      info = await deps.deliverySlots?.(d.key);
    } catch {
      info = null;
    }
    const step = Number(info?.slotMinutes) || slotSettings(shop.webOrdering).minutes;
    const all = slotsBetween(d.start, d.end, step);
    const full = new Set((Array.isArray(info?.full) ? info.full : []).map(slotMins));
    return { d, step, all, full };
  };

  const slotQuick = (plan, around) => {
    let free = plan.all.filter((m) => !plan.full.has(m));
    if (around != null) free = [...free].sort((a, b) => Math.abs(a - around) - Math.abs(b - around) || a - b).slice(0, 12).sort((a, b) => a - b);
    return free.slice(0, 12).map((m) => ({ title: t.time(fmtMins(m)), payload: `SLOT:${fmtMins(m)}` }));
  };

  const askSlot = async (intro) => {
    const plan = await slotPlan();
    if (!plan || plan.d.key !== s.slotDay) {
      s.stage = 'type';
      return say(t.noDelivery, [{ title: t.btnPickup, payload: P.PICKUP }, { title: t.btnHuman, payload: P.HUMAN }]);
    }
    s.slotFull = [...plan.full].map(fmtMins);
    s.slotStep = plan.step;
    const quick = slotQuick(plan);
    if (!quick.length) {
      s.stage = 'type';
      return say(t.slotsFull, [{ title: t.btnPickupInstead, payload: P.PICKUP }, { title: t.btnHuman, payload: P.HUMAN }]);
    }
    s.stage = 'slot';
    say(intro ?? t.askSlot(t.day(s.slotDay, dowOfKey(s.slotDay)), plan.step), quick);
  };

  const setSlot = async (hhmm) => {
    const step = s.slotStep || slotSettings(shop.webOrdering).minutes;
    const d = nextDelivery(now, web);
    if (!d || d.key !== s.slotDay) return askSlot();
    const all = slotsBetween(d.start, d.end, step);
    const mins = slotStart(slotMins(hhmm), step);
    if (!all.includes(mins)) {
      return say(t.slotOutside(d.start, d.end), slotQuick({ all, full: new Set((s.slotFull ?? []).map(slotMins)) }, slotMins(hhmm)));
    }
    const full = new Set((s.slotFull ?? []).map(slotMins));
    if (full.has(mins)) {
      const next = nearestFree(mins, all, full);
      if (next == null) {
        s.stage = 'type';
        return say(t.slotsFull, [{ title: t.btnPickupInstead, payload: P.PICKUP }, { title: t.btnHuman, payload: P.HUMAN }]);
      }
      return say(t.slotTaken(fmtMins(mins), fmtMins(next)), slotQuick({ all, full }, mins));
    }
    s.deliverAt = zonedToDate(s.slotDay, fmtMins(mins)).toISOString();
    s.when = `${t.day(s.slotDay, dowOfKey(s.slotDay))}, ${t.time(fmtMins(mins))}`;
    // Chọn lại giờ sau khi máy chủ báo khung vừa bị lấy: đã có tên, SĐT thì về bước xác nhận
    if (s.name && s.phone) return showSummary();
    askName();
  };

  const setAddress = async (addr) => {
    const a = addr.trim().slice(0, 200);
    const zone = a.length >= 5 ? matchZone(a, zones) : null;
    if (!zone) {
      return say(t.noZone(zones.map((z) => z.name).join(', ')), [{ title: t.btnPickupInstead, payload: P.PICKUP }, { title: t.btnHuman, payload: P.HUMAN }]);
    }
    s.address = a;
    s.fee = Number(zone.fee) || 0;
    say(t.zoneFee(zone.name, s.fee));
    await askSlot();
  };

  const askName = () => {
    s.stage = 'name';
    const quick = [];
    if (s.savedName) quick.push({ title: short(s.savedName), payload: P.NAME_SAVED });
    if (s.profileName && s.profileName !== s.savedName) quick.push({ title: short(s.profileName), payload: P.NAME_PROFILE });
    say(t.askName, quick);
  };

  const setName = (name) => {
    const n = name.trim().slice(0, 80);
    if (!n) return say(t.askName);
    s.name = n;
    s.stage = 'phone';
    const quick = [];
    if (s.savedPhone) quick.push({ title: short(s.savedPhone), payload: P.PHONE_SAVED });
    quick.push({ type: 'phone' });
    say(t.askPhone, quick);
  };

  const setPhone = (phone) => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return say(t.badPhone, [{ type: 'phone' }]);
    s.phone = phone.trim().slice(0, 30);
    s.stage = 'note';
    say(t.askNote, [{ title: t.btnNoNote, payload: P.NO_NOTE }]);
  };

  const showSummary = () => {
    s.stage = 'confirm';
    const { lines, sum } = cartLines();
    if (!lines) return goCheckout();
    s.orderKey ??= `m-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
    say(
      t.summary({
        lines,
        fee: s.type === 'delivery' ? s.fee : 0,
        total: round2(sum + (s.type === 'delivery' ? s.fee || 0 : 0)),
        delivery: s.type === 'delivery',
        when: s.when,
        address: s.address,
        name: s.name,
        phone: s.phone,
        note: s.note,
      }),
      [
        { title: t.btnConfirm, payload: P.CONFIRM },
        { title: t.btnEdit, payload: P.EDIT },
        { title: t.btnCancel, payload: P.CANCEL },
      ],
    );
  };

  const resetOrder = () => {
    s.cart = [];
    s.stage = 'idle';
    for (const k of ['type', 'deliverAt', 'when', 'slotDay', 'slotFull', 'slotStep', 'address', 'fee', 'name', 'phone', 'note', 'autoNote', 'orderKey', 'pickupDay']) delete s[k];
  };

  const place = async () => {
    if (!s.cart.length || !s.name || !s.phone || !s.deliverAt) return goCheckout();
    const note = ['[Messenger]', s.autoNote, s.note].filter(Boolean).join(' ').slice(0, 300);
    const payload = {
      type: s.type,
      name: s.name,
      phone: s.phone,
      address: s.type === 'delivery' ? s.address : '',
      note,
      deliverAt: s.deliverAt,
      items: s.cart.map((c) => ({ id: c.id, qty: c.qty })),
      lang,
      marketingConsent: false, // bot không xin phép gửi quảng cáo, nên luôn để false
      clientKey: s.orderKey,
    };
    let res;
    try {
      res = await deps.placeOrder?.(payload);
    } catch {
      res = null;
    }
    if (!res) return say(t.errors.other, [{ title: t.btnConfirm, payload: P.CONFIRM }, { title: t.btnHuman, payload: P.HUMAN }]);
    if (res.error) {
      const e = res.error;
      if (e === 'time') {
        say(t.tooSoon(res.leadMinutes ?? web.leadMinutes));
        return s.type === 'delivery' ? goCheckout() : askPickupTime();
      }
      if (e === 'slot_taken' && s.type === 'delivery') {
        s.deliverAt = null;
        const note = res.next ? t.slotTakenLate(res.next) : t.slotsFull;
        return askSlot(note);
      }
      if (e === 'closed_date' || e === 'delivery_day' || e === 'cutoff') {
        say(t.errors[e]);
        return goCheckout();
      }
      if (e === 'zone' || e === 'address') {
        say(t.errors.zone);
        s.stage = 'address';
        return;
      }
      if (e === 'unavailable') {
        const gone = menu.find((m) => m.name === res.item);
        if (gone) {
          gone.available = false;
          s.cart = s.cart.filter((c) => c.id !== gone.id);
        }
        say(t.unavailable(res.item ?? '?'));
        if (!s.cart.length) {
          s.stage = 'ordering';
          return say(t.cartEmpty, mainQuick());
        }
        return showSummary();
      }
      if (e === 'name') return askName();
      if (e === 'phone') {
        s.stage = 'phone';
        return say(t.badPhone, [{ type: 'phone' }]);
      }
      const msg = t.errors[e] ?? t.errors.other;
      return say(msg, [{ title: t.btnConfirm, payload: P.CONFIRM }, { title: t.btnHuman, payload: P.HUMAN }]);
    }
    s.savedName = s.name;
    s.savedPhone = s.phone;
    if (s.type === 'delivery') s.savedAddress = s.address;
    s.lastOrder = { number: res.number, at: now.toISOString() };
    say(res.duplicate ? t.duplicate(res.number) : t.placed(res.number, res.total, payload.type === 'pickup' ? shop?.shopAddress : ''));
    resetOrder();
  };

  // Hỏi giá / còn hay hết của món khách nhắc tới
  const answerPrices = (items) => {
    const lines = items
      .map((i) => byId.get(i.id))
      .filter(Boolean)
      .map((m) => t.priceLine(m.name, m.price, m.portion, m.available !== false));
    say(t.priceOf(lines.join('\n')), [{ title: t.btnOrder, payload: P.ORDER }, { title: t.btnMenu, payload: P.MENU }]);
  };

  // ---------------- nút bấm ----------------
  const payload = input.payload;
  if (payload) {
    if (payload.startsWith('SLOT:')) {
      if (s.stage === 'slot') await setSlot(payload.slice(5));
      return { state: s, out }; // nút cũ thì bỏ qua
    }
    if (payload.startsWith('TIME:')) {
      const [key, time] = payload.slice(5).split('T');
      if (s.stage !== 'time' && s.stage !== 'time_typed') return { state: s, out }; // nút cũ
      if (!setPickupTime(key, time)) askPickupTime();
      return { state: s, out };
    }
    switch (payload) {
      case P.START:
        say(t.hello(shop.shopName), mainQuick());
        break;
      case P.MENU:
        sendMenu();
        break;
      case P.ORDER:
        s.stage = 'ordering';
        if (s.cart.length) showCart();
        else sendMenu();
        break;
      case P.INFO:
        sendInfo();
        break;
      case P.HUMAN:
        handoff(t.handoff);
        break;
      case P.DONE:
        goCheckout();
        break;
      case P.CLEAR:
        s.cart = [];
        s.stage = 'ordering';
        say(t.cleared, mainQuick());
        break;
      case P.PICKUP:
        if (!s.cart.length) goCheckout();
        else askPickupTime();
        break;
      case P.DELIVERY:
        if (!s.cart.length) goCheckout();
        else askDelivery();
        break;
      case P.OTHER_TIME:
        s.stage = 'time_typed';
        say(t.askTimeTyped);
        break;
      case P.ADDR_SAVED:
        if (s.stage === 'address' && s.savedAddress) await setAddress(s.savedAddress);
        break;
      case P.NAME_SAVED:
        if (s.stage === 'name' && s.savedName) setName(s.savedName);
        break;
      case P.NAME_PROFILE:
        if (s.stage === 'name' && s.profileName) setName(s.profileName);
        break;
      case P.PHONE_SAVED:
        if (s.stage === 'phone' && s.savedPhone) setPhone(s.savedPhone);
        break;
      case P.NO_NOTE:
        if (s.stage === 'note') {
          s.note = '';
          showSummary();
        }
        break;
      case P.CONFIRM:
        if (s.stage === 'confirm') await place();
        break;
      case P.EDIT:
        s.stage = 'ordering';
        showCart();
        break;
      case P.CANCEL:
        resetOrder();
        say(t.cancelled, mainQuick());
        break;
      default:
        say(t.fallback, mainQuick());
    }
    return { state: s, out };
  }

  // ---------------- tin chữ ----------------
  if (!text) {
    if (input.attachment === 'like') say(t.thanks);
    else say(t.attachment, mainQuick());
    return { state: s, out };
  }

  const intent = intentOf(text);
  if (intent === 'allergy') {
    handoff(t.allergy);
    return { state: s, out };
  }
  if (intent === 'bank') {
    handoff(t.bank); // quán tự gửi số tài khoản
    return { state: s, out };
  }
  if (intent === 'human') {
    handoff(t.handoff);
    return { state: s, out };
  }
  if (intent === 'cancel' && s.stage !== 'idle') {
    resetOrder();
    say(t.cancelled, mainQuick());
    return { state: s, out };
  }

  const nt = norm(text);
  switch (s.stage) {
    case 'type':
      if (/ (lay|den lay|tu lay|pickup|pick up|collect) /.test(nt)) askPickupTime();
      else if (/ (giao|ship|delivery|deliver) /.test(nt)) askDelivery();
      else goCheckout();
      return { state: s, out };
    case 'time':
    case 'time_typed': {
      const w = parseWhen(text, now, s.pickupDay, norm);
      if (!w) say(t.badTime);
      else setPickupTime(w.key, w.time);
      return { state: s, out };
    }
    case 'address':
      if (intent === 'menu' || intent === 'hello') {
        say(t.stageHint.address);
        return { state: s, out };
      }
      await setAddress(text);
      return { state: s, out };
    case 'slot': {
      const w = parseWhen(text, now, s.slotDay, norm);
      if (!w) say(t.badSlot);
      else if (w.key !== s.slotDay) say(t.slotDayOnly(t.day(s.slotDay, dowOfKey(s.slotDay))));
      else await setSlot(w.time);
      return { state: s, out };
    }
    case 'name':
      setName(text);
      return { state: s, out };
    case 'phone':
      setPhone(text);
      return { state: s, out };
    case 'note':
      s.note = / (khong|ko|k|no|none|nope|khong co) /.test(nt) && nt.trim().split(' ').length <= 3 ? '' : text.slice(0, 250);
      showSummary();
      return { state: s, out };
    case 'confirm':
      if (/ (ok|oke|okay|yes|dung|dung roi|xac nhan|dong y|confirm|chot) /.test(nt) && nt.trim().split(' ').length <= 4) {
        await place();
        return { state: s, out };
      }
      break; // còn lại: xử lý như tin thường (vd thêm món)
    default:
  }

  if (intent === 'done') {
    goCheckout();
    return { state: s, out };
  }

  const index = buildIndex(menu, dishes);
  const parsed = parseItems(text, index);
  if (parsed.items.length) {
    if (isQuestion(text) && intent !== 'order') answerPrices(parsed.items);
    else {
      addItems(parsed.items);
      if (parsed.unknown.length) say(t.notUnderstood(parsed.unknown));
    }
    return { state: s, out };
  }

  // Không tìm thấy món bằng tên: nếu chủ quán bật AI thì nhờ AI đọc giúp (kết quả vẫn qua bước kiểm tra như trên)
  if (deps.aiParse && (s.stage === 'ordering' || intent === 'order') && !['menu', 'info', 'hello', 'thanks'].includes(intent)) {
    let ai = [];
    try {
      ai = (await deps.aiParse(text, menu.filter((m) => m.available !== false))) ?? [];
    } catch {
      ai = [];
    }
    const valid = ai.filter((i) => byId.has(i.id) && Number(i.qty) > 0).map((i) => ({ id: i.id, qty: Number(i.qty) }));
    if (valid.length) {
      addItems(valid);
      return { state: s, out };
    }
  }

  if (intent === 'menu') sendMenu();
  else if (intent === 'order') {
    s.stage = 'ordering';
    if (s.cart.length) showCart();
    else sendMenu();
  } else if (intent === 'info') sendInfo();
  else if (intent === 'hello') say(t.hello(shop.shopName), mainQuick());
  else if (intent === 'thanks') say(t.thanks);
  else if (s.stage === 'ordering') say(t.notUnderstood([text.slice(0, 60)]), s.cart.length ? orderQuick() : mainQuick());
  else say(t.fallback, mainQuick());
  return { state: s, out };
}

// Dùng cho tests: chạy giờ cố định
export const _internal = { addDaysKey, localParts };
