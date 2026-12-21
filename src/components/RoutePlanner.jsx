import { Fragment, useEffect, useMemo, useState } from 'react';
import { AlarmClock, Banknote, Check, Clock, Loader2, LocateFixed, MapPin, Navigation, Phone, Route, Send, Store, Truck, X } from 'lucide-react';
import { deadlineOf, dueInfo, formatDue, isWindowedOrder } from '../lib/due';
import { cachedGeocode, currentPosition, directionsUrl, geocode, routeSegments } from '../lib/geo';
import { geoRecordFor, storedGeoOf } from '../lib/orderGeo';
import { isShippedToday, PAYMENT_METHODS } from '../lib/orderStatus';
import { mapsUrl, routeText, shareText } from '../lib/shareOrder';
import { estimateRunMinutes, formatMinutes, planRoute, planRouteByArea, sideOf, SLOT_OPTIONS } from '../lib/route';
import { gpsAnchor, loadAnchor, loadStoredAnchor, resolveStart, stopAnchor, storeAnchor } from '../lib/routeStart';
import { formatMoney, orderTotal, unpaidSummary } from '../lib/stats';

// Bộ chọn cách trả khi bấm "Đã thu" — cùng PAYMENT_METHODS và cùng cách ghi
// (onSetPaid(id, true, method)) như nút "Đã thanh toán" trên thẻ đơn ở
// OrdersPage. Thu tiền là cờ `paid` RIÊNG, không gộp vào "Đã giao xong" (A9+B3).
function PayChooser({ order, onSetPaid, onClose }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm font-semibold text-slate-600">Khách trả bằng:</span>
      {PAYMENT_METHODS.map((m) => (
        <button
          key={m.id}
          onClick={() => {
            onSetPaid?.(order.id, true, m.id);
            onClose();
          }}
          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-sm font-semibold text-white active:bg-emerald-600"
        >
          {m.label}
        </button>
      ))}
      <button onClick={onClose} className="px-1.5 py-1.5 text-sm text-slate-500">
        Huỷ
      </button>
    </span>
  );
}

const pad = (n) => String(n).padStart(2, '0');
// Địa chỉ rút gọn còn suburb: lấy đoạn cuối sau dấu phẩy, bỏ bang + postcode
// ("12 Smith St, Wodonga VIC 3690" -> "Wodonga"); không tách được thì giữ nguyên địa chỉ.
const shortAddress = (address) => {
  if (!address) return '';
  const last = address.split(',').map((x) => x.trim()).filter(Boolean).pop() ?? '';
  const cleaned = last.replace(/\b(VIC|NSW|QLD|SA|WA|TAS|NT|ACT)\b/gi, '').replace(/\b\d{4}\b/g, '').trim();
  return cleaned || address;
};
const hhmm = (iso) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// (Đã bỏ bộ lọc theo ngày: đơn đang giao thì hiện hết, bất kể giờ giao thuộc ngày nào —
// xem ghi chú ở `active` bên dưới.)

// Lộ trình giao cho các đơn đang đi giao (trạng thái "Đang giao"): đơn của hôm nay và đơn tồn từ hôm trước
export default function RoutePlanner({ orders, now, settings, onSetStatus, onSetPaid, onStoreGeo }) {
  // Đơn đang mở bộ chọn cách trả cho nút "Đã thu" (tại điểm dừng hoặc ở khối
  // "Đã giao hôm nay"); null = không đơn nào
  const [choosingPayId, setChoosingPayId] = useState(null);
  // Mốc "xe đang ở đâu" gần nhất mà máy này biết chắc (GPS / điểm vừa giao / vừa
  // chất hàng ở quán) — xem lib/routeStart. Lưu trên máy nên đổi tab không mất.
  const [anchor, setAnchorState] = useState(loadStoredAnchor);
  const setAnchor = (a) => {
    setAnchorState(a);
    storeAnchor(a);
  };
  const [slotMinutes, setSlotMinutes] = useState(30);
  // B7 (PR #113-4, Paul chốt 06/12): màn lộ trình KHÔNG còn công tắc chọn cách
  // xếp — cách xếp đọc từ Cài đặt (settings.routeMode, mặc định 'area': theo
  // khu vực có ràng buộc khung giờ, thay mặc định "Theo giờ" của PR #112).
  // 'area': tối ưu "kịp giờ trước, ít km sau" — bên Wodonga trước, qua Albury –
  // Lavington sau, chỉ qua sông sớm khi có đơn sắp tới hạn (lib/route). 'time':
  // ưu tiên khung giờ giao trước (chỉ khi chủ quán đổi trong Cài đặt).
  const mode = settings?.routeMode === 'time' ? 'time' : 'area';
  const webOrdering = settings?.webOrdering ?? null;
  const homeSide = sideOf(settings?.shopAddress) ?? 'vic';
  const [state, setState] = useState({ status: 'idle' });
  // Tăng sau mỗi lần tra địa chỉ để đọc lại kết quả đã lưu
  const [geoVersion, setGeoVersion] = useState(0);
  const [shareMsg, setShareMsg] = useState(null);
  // Điểm quán: chỉ đọc toạ độ đã tra sẵn trên máy, không gọi mạng ở đây
  const shop = useMemo(() => {
    if (!settings?.shopAddress) return null;
    const hit = cachedGeocode(settings.shopAddress);
    return hit && !hit.notFound ? { lat: hit.lat, lng: hit.lng, label: `Quán: ${settings.shopAddress}` } : null;
    // geoVersion: đọc lại sau khi nút GPS vừa tra xong địa chỉ quán
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings?.shopAddress, geoVersion]);
  // Máy chưa từng tra toạ độ quán: tra MỘT lần ở nền (kết quả lưu lại trên máy như
  // mọi địa chỉ khác) để lộ trình có điểm xuất phát ngay cả khi chưa bấm nút GPS.
  useEffect(() => {
    const address = settings?.shopAddress;
    if (!address || cachedGeocode(address) !== undefined) return undefined;
    let alive = true;
    geocode(address)
      .then(() => alive && setGeoVersion((v) => v + 1))
      .catch(() => {
        // không có mạng: lần mở sau thử lại; lộ trình vẫn chạy được không cần điểm quán
      });
    return () => {
      alive = false;
    };
  }, [settings?.shopAddress]);
  // Điểm xuất phát = mốc gần nhất còn mới; không có thì điểm quán; không có nữa thì null
  const start = useMemo(() => resolveStart(anchor, shop, now.getTime()), [anchor, shop, now]);
  // Link chỉ đường: chỉ đặt điểm đi khi đó là vị trí GPS thật; còn lại để app bản
  // đồ tự lấy vị trí hiện tại của máy (chính xác hơn mốc suy ra)
  const linkStart = start?.kind === 'gps' ? start : null;
  // Bấm "Đã mang đi" = đang chất hàng ở quán; bấm "Đã giao xong" / "Giao không
  // được" ở một điểm = xe đang ở điểm đó. Ghi mốc để các điểm còn lại tính từ đúng chỗ.
  // (Chưa biết toạ độ quán thì chỉ bỏ mốc "điểm vừa giao" của chuyến trước, giữ mốc GPS.)
  const markLoaded = () => {
    const a = loadAnchor(shop);
    if (a) setAnchor(a);
    else if (anchor?.kind === 'stop') setAnchor(null);
  };
  const markAtStop = (order, g) => {
    const a = stopAnchor(order, g);
    if (a) setAnchor(a);
  };

  // Mọi đơn đang giao đều hiện, bất kể giờ giao thuộc ngày nào: đã bấm "Đã mang đi"
  // là đơn đã lên xe, phải thấy trong lộ trình để đi giao (ý Paul 21/11 — trước đây
  // đơn hẹn ngày mai bị lọc mất, danh sách trống mà không có lời giải thích).
  // Đơn tồn hôm trước rơi vào khung "Đã trễ giờ"; đơn ngày mai nằm ở khung giờ có
  // ghi thêm ngày (xem slotOf trong lib/route) để khỏi lẫn với khung của hôm nay.
  const active = useMemo(() => orders.filter((o) => o.status === 'delivering'), [orders]);
  // planRoute cần giờ giao để chia khung giờ; đơn chưa có giờ giao xếp vào một nhóm riêng ở cuối
  // Đơn "chưa hẹn giờ" (timeTbd): giờ giữ chỗ không phải giờ hẹn — xếp vào nhóm
  // chưa có giờ như đơn thiếu giờ, không tính trễ, không xếp theo giờ giữ chỗ (F1)
  const plannable = useMemo(() => active.filter((o) => o.deliverAt && !o.timeTbd), [active]);
  const noTime = useMemo(() => active.filter((o) => !o.deliverAt || o.timeTbd), [active]);

  // Đơn đã giao xong thuộc chuyến hôm nay: đơn giao hàng được bấm "Đã giao xong" trong
  // ngày hôm nay (theo mốc shippedAt). Đơn đã ship từ các ngày trước — kể cả đơn tồn
  // vừa giao bù — chỉ tính vào ngày thật sự giao xong, nên lịch sử không làm sai
  // tiến độ và tiền của chuyến hiện tại. Đơn ship trước khi app có shippedAt thì
  // không có mốc, không được tính (đúng ý: đó là lịch sử).
  const shippedRun = useMemo(
    () => orders.filter((o) => o.type === 'delivery' && isShippedToday(o, now)),
    [orders, now]
  );
  const runPaidTotal = shippedRun.filter((o) => o.paid).reduce((s, o) => s + orderTotal(o), 0);
  // Chưa thu của chuyến hôm nay qua hàm dùng chung, kỳ 'trip' (đã giao xong hôm
  // nay theo shippedAt — D-c), chỉ đơn giao hàng như shippedRun ở trên.
  const runUnpaid = useMemo(
    () => unpaidSummary(orders.filter((o) => o.type === 'delivery'), 'trip', now),
    [orders, now],
  );
  const runUnpaidTotal = runUnpaid.total;

  // Toạ độ ưu tiên bản đã LƯU TRÊN ĐƠN (mọi máy dùng chung, xem lib/orderGeo.js);
  // đơn chưa có thì tạm đọc cache của máy như trước. Địa chỉ chưa tra thì chưa có.
  const geo = useMemo(() => {
    const map = new Map();
    for (const o of active) {
      if (!o.customer?.address) {
        map.set(o.id, null);
        continue;
      }
      const stored = storedGeoOf(o);
      if (stored) {
        map.set(o.id, stored);
        continue;
      }
      const hit = cachedGeocode(o.customer.address);
      map.set(o.id, hit && !hit.notFound ? hit : null);
    }
    return map;
  }, [active, geoVersion]);
  const unchecked = active.filter(
    (o) => o.customer?.address && !storedGeoOf(o) && cachedGeocode(o.customer.address) === undefined,
  );

  const plan = useMemo(() => {
    // Chế độ khu vực: đơn chưa có giờ giao cũng nằm trong lộ trình (không có hạn
    // chót, chèn vào chỗ tiện đường) thay vì dồn hết xuống cuối
    if (mode === 'area') {
      return planRouteByArea(active, geo, start, now, { homeSide, webOrdering, startAt: start?.at ?? null });
    }
    const base = planRoute(plannable, geo, start, now, slotMinutes, webOrdering);
    if (!noTime.length) return base;
    const firstIndex = base.slots.reduce((n, s) => n + s.stops.length, 0);
    const extra = {
      label: 'Chưa có giờ giao',
      overdue: false,
      stops: noTime.map((o, i) => ({ order: o, geo: geo.get(o.id) ?? null, distanceKm: null, index: firstIndex + i + 1 })),
    };
    return { slots: [...base.slots, extra], totalKm: base.totalKm };
  }, [active, plannable, noTime, geo, start, now, slotMinutes, mode, homeSide, webOrdering]);
  const stops = plan.slots.flatMap((s) => s.stops);
  const located = stops.filter((s) => s.geo);

  // Điểm bắt đầu của từng chặng chỉ đường: điểm có toạ độ ngay trước đó trong lộ trình;
  // điểm đầu tiên lấy điểm xuất phát (chưa có thì app bản đồ tự dùng vị trí hiện tại)
  const legOrigin = useMemo(() => {
    const map = new Map();
    let prev = linkStart;
    for (const s of stops) {
      if (!s.geo) continue;
      map.set(s.order.id, prev);
      prev = s.geo;
    }
    return map;
  }, [stops, linkStart]);

  // Link lộ trình đầy đủ: chuyến dài hơn giới hạn điểm của một link thì chia thành
  // nhiều đoạn nối tiếp nhau (xem routeSegments ở lib/geo) để không điểm nào bị cắt.
  // from/to là khoảng điểm (theo thứ tự các điểm có toạ độ) mà đoạn đó phụ trách;
  // đoạn sau tính từ điểm cuối của đoạn trước vì đó là điểm bắt đầu của nó.
  const segments = routeSegments(linkStart, located.map((s) => s.geo));
  const segSpans = segments.map((seg, i) => {
    const before = segments.slice(0, i).reduce((n, s) => n + s.points.length, 0);
    return { ...seg, from: i === 0 ? 1 : before, to: before + seg.points.length };
  });

  const run = async () => {
    const warnings = [];
    setState({ status: 'working', text: 'Đang lấy vị trí GPS…' });
    let origin = null;
    try {
      origin = { ...(await currentPosition()), label: 'Vị trí hiện tại (GPS)', kind: 'gps' };
    } catch (err) {
      if (settings.shopAddress) {
        try {
          const shop = await geocode(settings.shopAddress);
          if (shop) origin = { ...shop, label: `Quán: ${settings.shopAddress}`, kind: 'shop' };
        } catch {
          // không tra được địa chỉ quán: bắt đầu từ đơn sớm nhất
        }
      }
      warnings.push(
        `${err.message}. ${origin ? 'Đang tính từ địa chỉ quán.' : 'Bắt đầu từ đơn sớm nhất (nhập "Địa chỉ quán" trong Cài đặt app để có điểm xuất phát).'}`
      );
    }
    // Lấy được GPS / điểm quán thì đó là mốc mới; không được thì giữ mốc đang có
    if (origin) setAnchor(gpsAnchor(origin));

    const todo = active.filter(
      (o) => o.customer?.address && !storedGeoOf(o) && cachedGeocode(o.customer.address) === undefined,
    );
    try {
      for (const [i, o] of todo.entries()) {
        setState({ status: 'working', text: `Đang tìm địa chỉ trên bản đồ ${i + 1}/${todo.length}…` });
        const found = await geocode(o.customer.address);
        // Tra được thì lưu luôn lên đơn để các máy khác khỏi tra lại
        if (found && onStoreGeo) onStoreGeo(o.id, geoRecordFor(o.customer.address, found));
        setGeoVersion((v) => v + 1);
      }
    } catch (err) {
      warnings.push(err.message);
    }
    setGeoVersion((v) => v + 1);
    setState({ status: 'ready', warnings });
  };

  const shareRoute = async () => {
    try {
      const result = await shareText(routeText(plan, linkStart, settings.shopName, settings.mapsApp));
      if (result === 'copied') setShareMsg('Đã copy lộ trình, dán vào Zalo / Messenger cho shipper');
    } catch {
      setShareMsg('Không copy được, hãy thử lại');
    }
    setTimeout(() => setShareMsg(null), 4000);
  };

  // Tiến độ + đối soát nhanh của chuyến giao hôm nay (chỉ đọc, không lưu trạng thái chuyến)
  const runSummary = (active.length > 0 || shippedRun.length > 0) && (
    <section className="space-y-1.5 rounded-3xl border border-slate-200 bg-card p-4 shadow-sm">
      <p className="font-bold text-slate-900">
        Đã giao {shippedRun.length}/{shippedRun.length + active.length} điểm
        {active.length > 0 && <span className="font-semibold text-slate-500"> · còn {active.length} điểm đang giao</span>}
      </p>
      {shippedRun.length > 0 && (
        <p className="text-sm text-slate-600">
          Đã giao xong {shippedRun.length} đơn · Đã thu <b className="text-emerald-600">{formatMoney(runPaidTotal)}</b> ·
          Chưa thu <b className="text-red-600">{formatMoney(runUnpaidTotal)}</b>
        </p>
      )}
    </section>
  );

  // Đơn đã giao xong HÔM NAY (shippedRun): liệt kê ngay dưới ô tiến độ để đơn
  // nào chưa thu thì bấm "Đã thu" tại đây — nút RIÊNG cạnh thông tin đơn, mở bộ
  // chọn cách trả như trên thẻ đơn (A9+B3). Đơn đã thu chỉ hiện nhãn, không nút.
  const shippedSection = shippedRun.length > 0 && (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm">
      <h3 className="flex items-center gap-2 bg-slate-100 px-4 py-3 font-bold text-slate-800">
        <Check size={17} /> Đã giao hôm nay ({shippedRun.length})
      </h3>
      <ul className="divide-y divide-slate-100">
        {shippedRun.map((order) => (
          <li key={order.id} className="space-y-2 px-4 py-3">
            <p className="font-bold text-slate-900">
              #{order.number} · {order.customer?.name || 'Khách'}
            </p>
            <p className="text-sm text-slate-500">
              {formatMoney(orderTotal(order))}
              {order.paid ? (
                <span className="font-semibold text-emerald-600"> · đã thu tiền</span>
              ) : (
                <span className="font-semibold text-red-600"> · chưa thu tiền</span>
              )}
            </p>
            {!order.paid &&
              (choosingPayId === order.id ? (
                <PayChooser order={order} onSetPaid={onSetPaid} onClose={() => setChoosingPayId(null)} />
              ) : (
                <button
                  onClick={() => setChoosingPayId(order.id)}
                  className="flex items-center gap-1 rounded-lg border border-emerald-500 px-3 py-1.5 text-sm font-semibold text-emerald-700 active:bg-emerald-50"
                >
                  <Banknote size={14} /> Đã thu
                </button>
              ))}
          </li>
        ))}
      </ul>
    </section>
  );

  // Đơn giao không được (khách vắng nhà, sai địa chỉ…): nằm ngay dưới lộ trình, gọi khách hẹn lại rồi Giao lại, hoặc Huỷ
  const failed = orders.filter((o) => o.status === 'failed');
  const failedSection = failed.length > 0 && (
    <section className="overflow-hidden rounded-3xl border border-red-200 bg-card shadow-sm">
      <h3 className="flex items-center gap-2 bg-red-50 px-4 py-3 font-bold text-red-700">
        <X size={17} /> Giao không được ({failed.length})
      </h3>
      <ul className="divide-y divide-red-100">
        {failed.map((order) => (
          <li key={order.id} className="space-y-2 px-4 py-3">
            <p className="font-bold text-slate-900">
              #{order.number} · {order.customer?.name || 'Khách'}
            </p>
            {order.customer?.address && <p className="text-sm text-slate-600">{order.customer.address}</p>}
            <p className="text-sm text-slate-500">
              {formatMoney(orderTotal(order))}
              {!order.paid && <span className="font-semibold text-red-600"> · chưa thu tiền</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {order.customer?.phone && (
                <a
                  href={`tel:${order.customer.phone}`}
                  className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-700 active:bg-slate-200"
                >
                  <Phone size={14} /> Gọi
                </a>
              )}
              <button
                onClick={() => onSetStatus(order.id, 'delivering')}
                className="order-last flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-blue-500 px-3 py-1.5 text-sm font-semibold text-white active:bg-blue-600"
              >
                <Navigation size={14} /> Giao lại
              </button>
              <button
                onClick={() => window.confirm(`Huỷ đơn #${order.number}?`) && onSetStatus(order.id, 'cancelled')}
                className="flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600 active:bg-slate-200"
              >
                <X size={14} /> Huỷ
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );

  // Đơn giao đã nấu xong (status done) chờ mang đi: trước đây phải qua Đơn hàng → Giao hàng
  // mới bấm được "Đã mang đi" (lý do duy nhất còn giữ chế độ Danh sách ở Đơn ship); nay khối
  // này nằm ngay đầu trang Đơn ship (issue #69), bấm là đơn tự vào lộ trình bên dưới.
  // Thứ tự trong khối = thứ tự shipper sẽ giao để còn chất xe theo thứ tự đó
  // (issue #79): chế độ khu vực thì lấy đúng thứ tự điểm dừng của planRouteByArea
  // (bên quán trước, qua sông sau), chế độ theo giờ giữ nguyên sắp theo giờ hẹn.
  // Toạ độ đọc như cách khối lộ trình lấy cho đơn đang giao: storedGeoOf trước,
  // cachedGeocode sau — không gọi geocode mạng cho các đơn này.
  const ready = useMemo(() => {
    const byTime = (a, b) => ((a.deliverAt || '9999') < (b.deliverAt || '9999') ? -1 : (a.deliverAt || '9999') > (b.deliverAt || '9999') ? 1 : 0);
    const list = orders.filter((o) => o.type === 'delivery' && o.status === 'done');
    if (mode !== 'area') return [...list].sort(byTime);
    const geoReady = new Map();
    for (const o of list) {
      if (!o.customer?.address) {
        geoReady.set(o.id, null);
        continue;
      }
      const stored = storedGeoOf(o);
      if (stored) {
        geoReady.set(o.id, stored);
        continue;
      }
      const hit = cachedGeocode(o.customer.address);
      geoReady.set(o.id, hit && !hit.notFound ? hit : null);
    }
    const ordered = planRouteByArea(list, geoReady, start, now, { homeSide, webOrdering }).slots.flatMap((slot) =>
      slot.stops.map((x) => x.order),
    );
    const seen = new Set(ordered.map((o) => o.id));
    // Đơn nào không lọt vào slot nào (không theo logic thường của planRouteByArea)
    // thì giữ ở cuối theo giờ hẹn để không biến mất khỏi khối.
    return [...ordered, ...list.filter((o) => !seen.has(o.id)).sort(byTime)];
  }, [orders, mode, start, now, homeSide, geoVersion, webOrdering]);
  const takeAllReady = () => {
    if (!window.confirm(`Mang đi tất cả ${ready.length} đơn?`)) return;
    for (const o of ready) onSetStatus(o.id, 'delivering');
    markLoaded();
  };
  const readySection = ready.length > 0 && (
    <section className="overflow-hidden rounded-3xl border border-emerald-200 bg-card shadow-sm">
      <h3 className="flex items-center gap-2 bg-emerald-50 px-4 py-3 font-bold text-emerald-700">
        <Truck size={17} /> Nấu xong, chờ mang đi ({ready.length})
      </h3>
      <p className="border-b border-emerald-100 bg-emerald-50/60 px-4 pb-2 text-xs text-emerald-700">
        Xếp theo thứ tự giao — chất đơn số 1 lên xe sau cùng (lấy ra đầu tiên).
      </p>
      <ul className="divide-y divide-emerald-100">
        {ready.map((order, i) => (
          <li key={order.id} className="flex items-center gap-3 px-4 py-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
              {i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-slate-900">
                #{order.number} · {order.customer?.name || 'Khách'}
              </p>
              {/* Giờ giao đứng trước, địa chỉ tự xuống hàng khi hẹp: ở 390px bản cũ cắt mất giờ ("Giao 08:0…") */}
              <p className="flex flex-wrap gap-x-1.5 text-sm text-slate-600">
                {order.deliverAt && !order.timeTbd ? (
                  <span className="whitespace-nowrap font-semibold text-blue-700">
                    Giao{' '}
                    {isWindowedOrder(order)
                      ? `${hhmm(order.deliverAt)}–${hhmm(deadlineOf(order, webOrdering))}`
                      : hhmm(order.deliverAt)}
                  </span>
                ) : (
                  <span className="whitespace-nowrap">Chưa có giờ giao</span>
                )}
                <span className="min-w-0 truncate">{shortAddress(order.customer?.address)}</span>
              </p>
            </div>
            <button
              onClick={() => {
                onSetStatus(order.id, 'delivering');
                markLoaded();
              }}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-white active:bg-emerald-600"
            >
              <Truck size={14} /> Đã mang đi
            </button>
          </li>
        ))}
      </ul>
      {ready.length >= 2 && (
        <button
          onClick={takeAllReady}
          className="w-full border-t border-emerald-100 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-700 active:bg-emerald-100"
        >
          Mang đi tất cả ({ready.length})
        </button>
      )}
    </section>
  );

  if (!active.length) {
    return (
      <div className="space-y-4">
        {readySection}
        {runSummary}
        {shippedSection}
        <p className="rounded-3xl bg-card px-5 py-12 text-center text-slate-400">
          {ready.length > 0
            ? 'Chưa có đơn nào đang giao — bấm “Đã mang đi” ở khối phía trên là đơn lên lộ trình'
            : 'Chưa có đơn nào đang giao — đơn nấu xong sẽ hiện ở đây để bấm “Đã mang đi”'}
        </p>
        {failedSection}
      </div>
    );
  }

  const working = state.status === 'working';

  return (
    <div className="space-y-4">
      {readySection}
      {runSummary}
      {shippedSection}
      {active.length === 0 && (
        <section className="rounded-3xl border border-slate-200 bg-card p-4 text-sm leading-relaxed text-slate-600 shadow-sm">
          Chưa có đơn nào đang giao. Đơn nấu xong hiện ở khối <b className="text-slate-800">“Nấu xong, chờ mang đi”</b>{' '}
          phía trên — bấm <b className="text-slate-800">“Đã mang đi”</b> là đơn lên xe và vào lộ trình ở đây, xếp sẵn
          thứ tự để đi giao.
        </section>
      )}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-card p-4 shadow-sm">
        {/* B7: không còn công tắc đổi cách xếp ở màn hằng ngày — cách xếp chọn
            trong Cài đặt (settings.routeMode). Ở đây chỉ ghi cách đang áp dụng. */}
        {mode === 'area' ? (
          <p className="text-sm text-slate-600">
            Xếp <b>theo khu vực + giờ hẹn</b> (đổi cách xếp trong Cài đặt): giao hết{' '}
            <b>bên {homeSide === 'vic' ? 'Wodonga' : 'Albury'}</b> rồi mới qua sông giao{' '}
            <b>{homeSide === 'vic' ? 'Albury – Lavington' : 'Wodonga'}</b>, gần trước xa sau. Đơn nào sắp tới hạn thì
            được đẩy lên trước cho kịp giờ, kể cả phải qua sông sớm. Giao xong điểm nào, app tự tính tiếp từ điểm đó.
          </p>
        ) : (
          <>
            <p className="text-sm text-slate-600">
              Thứ tự giao: <b>giờ sớm trước</b> (theo khung giờ) → <b>giao hết từng vùng</b> → <b>điểm gần trước, xa sau</b>.
            </p>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-slate-500">Khung giờ:</span>
              {SLOT_OPTIONS.map((m) => (
                <button
                  key={m}
                  onClick={() => setSlotMinutes(m)}
                  className={`rounded-full px-3 py-1 font-semibold ${slotMinutes === m ? 'bg-slate-900 text-slate-50' : 'bg-slate-100 text-slate-600'}`}
                >
                  {m} phút
                </button>
              ))}
            </div>
          </>
        )}
        <button
          onClick={run}
          disabled={working}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-500 py-3.5 font-semibold text-white active:bg-blue-600 disabled:opacity-60"
        >
          {working ? <Loader2 size={19} className="animate-spin" /> : <LocateFixed size={19} />}
          {working ? state.text : start && start.kind !== 'shop' ? 'Cập nhật vị trí & sắp xếp lại' : 'Lấy vị trí GPS & sắp xếp'}
        </button>
        {start && (
          <p className="flex items-center gap-2 text-sm text-slate-600">
            {start.kind === 'shop' ? <Store size={15} /> : start.kind === 'stop' ? <MapPin size={15} /> : <LocateFixed size={15} />}{' '}
            {start.kind === 'stop' ? 'Tính tiếp từ' : 'Xuất phát:'} {start.label}
          </p>
        )}
        {mode === 'area' && start && plan.lateCount > 0 && (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700" data-route-late={plan.lateCount}>
            Dự kiến {plan.lateCount} điểm tới trễ hơn giờ hẹn quá 10 phút (các điểm ghi “dự kiến trễ” bên dưới) — nên
            gọi báo khách trước.
          </p>
        )}
        {unchecked.length > 0 && !working && (
          <p className="text-sm font-semibold text-amber-700">
            {unchecked.length} địa chỉ chưa tìm trên bản đồ – bấm nút trên để sắp xếp đủ.
          </p>
        )}
        {state.warnings?.map((w, i) => (
          <p key={i} className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {w}
          </p>
        ))}
        {segments.length > 0 && (
          <>
            {/* Mặc định mở Apple Maps; Google Maps là lựa chọn phụ. Chuyến dài hơn
                giới hạn của một link thì mỗi đoạn một cặp nút như dưới đây. */}
            {segSpans.map((seg, i) => (
              <Fragment key={i}>
                <a
                  href={directionsUrl(seg.origin, seg.points, 'apple')}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-blue-500 py-3 font-semibold text-blue-600 active:bg-blue-50"
                >
                  <Navigation size={18} />
                  {segments.length > 1
                    ? `Mở lộ trình đoạn ${i + 1} trên Apple Maps (điểm ${seg.from}–${seg.to})`
                    : 'Mở lộ trình trên Apple Maps'}
                </a>
                <a
                  href={directionsUrl(seg.origin, seg.points, 'google')}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-center text-sm font-semibold text-slate-500 underline-offset-2 active:underline"
                >
                  {segments.length > 1
                    ? `hoặc mở đoạn ${i + 1} bằng Google Maps (điểm ${seg.from}–${seg.to})`
                    : 'hoặc mở lộ trình bằng Google Maps'}
                </a>
              </Fragment>
            ))}
          </>
        )}
        <button
          onClick={shareRoute}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-50 py-3 font-semibold text-blue-700 active:bg-blue-100"
        >
          <Send size={18} /> Gửi lộ trình cho shipper ({stops.length} điểm)
        </button>
        {shareMsg && <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm font-semibold text-blue-700">{shareMsg}</p>}
        {plan.totalKm > 0 && (
          <p className="text-center text-xs text-slate-400">
            Tổng ~{plan.totalKm.toFixed(1)} km đường chim bay · đường thật thường dài hơn
          </p>
        )}
        {plan.totalKm > 0 && stops.length > 0 && (() => {
          const est = estimateRunMinutes(plan.totalKm, stops.length);
          return (
            <div className="text-center">
              <p className="flex items-center justify-center gap-1.5 text-sm font-semibold text-slate-700">
                <Clock size={15} /> Ước tính giao xong ~{formatMinutes(est.total)}
              </p>
              <p className="text-xs text-slate-400">
                lái xe ~{formatMinutes(est.drive)} + {stops.length} điểm × 4 phút
              </p>
            </div>
          );
        })()}
      </section>

      {plan.slots.map((slot) => (
        <section key={slot.label} className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm">
          <h2
            className={`flex items-center gap-2 px-5 py-3 font-bold ${slot.overdue ? 'bg-red-50 text-red-600' : 'bg-slate-100 text-slate-800'}`}
          >
            {mode === 'area' ? <MapPin size={17} /> : <AlarmClock size={17} />} {slot.label}
          </h2>
          <ol className="divide-y divide-slate-100">
            {slot.stops.map(({ order, geo: g, distanceKm, index, eta, lateMin, earlyMin }, i) => {
              const due = dueInfo(order, now, webOrdering);
              const newZone = g?.zone && slot.stops[i - 1]?.geo?.zone !== g.zone;
              return (
                <li key={order.id} className="px-4 py-3">
                  {newZone && (
                    <p className="mb-2 inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700">
                      <MapPin size={12} /> {g.zone}
                    </p>
                  )}
                  <div className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500 font-bold text-white">
                      {index}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900">
                        #{order.number} · {order.customer.name}
                      </p>
                      <p className="flex flex-wrap items-center gap-x-2 text-sm">
                        {order.deliverAt && !order.timeTbd ? (
                          <span className="font-semibold text-blue-700">
                            {isWindowedOrder(order)
                              ? `Giao ${hhmm(order.deliverAt)}–${hhmm(deadlineOf(order, webOrdering))}`
                              : `Giao ${hhmm(order.deliverAt)}`}
                          </span>
                        ) : (
                          <span className="font-semibold text-amber-700">Chưa có giờ giao</span>
                        )}
                        {due && (
                          <span className={due.level === 'overdue' ? 'font-semibold text-red-600' : 'font-semibold text-slate-900'}>
                            {formatDue(due)}
                          </span>
                        )}
                        {distanceKm != null && <span className="text-slate-500">~{distanceKm.toFixed(1)} km</span>}
                        {/* Giờ dự kiến tới (chỉ khi biết điểm xuất phát): tính theo cùng công thức ước
                            tính của app — 40 km/h, đường thật ≈ 1,4 × chim bay, 4 phút mỗi điểm */}
                        {mode === 'area' && start && eta != null && (
                          <span
                            data-eta={order.id}
                            className={lateMin != null && lateMin > 10 ? 'font-semibold text-red-600' : 'text-slate-500'}
                          >
                            tới ~{hhmm(eta)}
                            {lateMin != null && lateMin > 10 ? ` · dự kiến trễ ~${lateMin} phút` : ''}
                          </span>
                        )}
                        {/* Tới sớm hơn giờ khách hẹn trên 1 tiếng: không sai, nhưng nhắc gọi trước kẻo khách chưa có nhà */}
                        {mode === 'area' && start && earlyMin != null && earlyMin > 60 && (
                          <span data-early={order.id} className="text-amber-700">
                            sớm hơn giờ hẹn ~{formatMinutes(earlyMin)} — nên gọi trước
                          </span>
                        )}
                      </p>
                      {order.customer.address ? (
                        <a
                          href={mapsUrl(order.customer.address, settings.mapsApp)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-h-11 items-center text-sm text-blue-700 underline decoration-blue-200 underline-offset-2"
                        >
                          {order.customer.address}
                        </a>
                      ) : (
                        <p className="text-sm font-semibold text-amber-700">Thiếu địa chỉ giao</p>
                      )}
                      {!g && order.customer.address && (
                        <p className="text-xs font-semibold text-amber-700">
                          {cachedGeocode(order.customer.address)?.notFound
                            ? 'Không tìm thấy địa chỉ trên bản đồ – kiểm tra lại địa chỉ'
                            : 'Chưa tìm trên bản đồ'}
                        </p>
                      )}
                      <p className="text-xs text-slate-500">
                        {order.items.map((it) => `${it.qty}× ${it.name}${it.note ? ` (${it.note})` : ''}`).join(', ')} · {formatMoney(orderTotal(order))}
                        {!order.paid && <b className="text-red-600"> · thu tiền</b>}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-11">
                    {order.customer.phone && (
                      <a
                        href={`tel:${order.customer.phone}`}
                        className="flex min-h-11 items-center gap-1 rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-semibold text-slate-600"
                      >
                        <Phone size={14} /> Gọi
                      </a>
                    )}
                    {g && (
                      <>
                        {/* Chỉ đường từng chặng (điểm trước → điểm này) để không dính giới hạn 10 điểm của link cả lộ trình.
                            Mặc định Apple Maps, Google Maps là phụ */}
                        <a
                          href={directionsUrl(legOrigin.get(order.id) ?? null, [g], 'apple')}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-h-11 items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-700 active:bg-blue-100"
                        >
                          <Navigation size={14} /> Chỉ đường (Apple Maps)
                        </a>
                        <a
                          href={directionsUrl(legOrigin.get(order.id) ?? null, [g], 'google')}
                          target="_blank"
                          rel="noreferrer"
                          className="flex min-h-11 items-center text-sm font-semibold text-slate-500 underline-offset-2 active:underline"
                        >
                          Google Maps
                        </a>
                      </>
                    )}
                    <button
                      onClick={() => {
                        onSetStatus(order.id, 'shipped');
                        markAtStop(order, g);
                      }}
                      className="order-last flex min-h-11 w-full items-center justify-center gap-1 rounded-lg bg-blue-500 px-3 py-1.5 text-sm font-semibold text-white active:bg-blue-600"
                    >
                      <Check size={14} /> Đã giao xong
                    </button>
                    {/* Thu tiền NGAY tại điểm dừng khi khách trả lúc nhận hàng:
                        nút "Đã thu" RIÊNG, cạnh nhưng không gộp vào "Đã giao
                        xong" — bấm giao xong không hề đụng cờ paid (A9+B3) */}
                    {!order.paid && choosingPayId !== order.id && (
                      <button
                        onClick={() => setChoosingPayId(order.id)}
                        className="flex items-center gap-1 rounded-lg border border-emerald-500 px-3 py-1.5 text-sm font-semibold text-emerald-700 active:bg-emerald-50"
                      >
                        <Banknote size={14} /> Đã thu
                      </button>
                    )}
                    {!order.paid && choosingPayId === order.id && (
                      <PayChooser order={order} onSetPaid={onSetPaid} onClose={() => setChoosingPayId(null)} />
                    )}
                    <button
                      onClick={() => {
                        if (!window.confirm(`Đơn #${order.number} giao không được (khách vắng, sai địa chỉ…)?`)) return;
                        onSetStatus(order.id, 'failed');
                        markAtStop(order, g);
                      }}
                      className="flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-sm font-semibold text-red-700 active:bg-red-100"
                    >
                      <X size={14} /> Giao không được
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {failedSection}

      <p className="flex items-center justify-center gap-1 text-xs text-slate-400">
        <Route size={12} /> Bản đồ: © OpenStreetMap
      </p>
    </div>
  );
}
