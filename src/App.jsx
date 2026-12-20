import { applyTheme } from './lib/theme';
import { InventoryProvider } from './hooks/useInventory';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import BottomNav from './components/BottomNav';
import OnlineOrderAlert from './components/OnlineOrderAlert';
import PrintStatus from './components/PrintStatus';
import PinLogin from './components/PinLogin';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import UndoToast from './components/UndoToast';
import PageErrorBoundary from './components/PageErrorBoundary';
import { NAV_ITEMS } from './components/navigation';
import useAlwaysOn from './hooks/useAlwaysOn';
import useKeyboardViewportFix from './hooks/useKeyboardViewportFix';
import useAuth from './hooks/useAuth';
import useCustomers from './hooks/useCustomers';
import useMenu from './hooks/useMenu';
import useNow from './hooks/useNow';
import useOrders from './hooks/useOrders';
import useSettings from './hooks/useSettings';
import { exportAll } from './lib/backup';
import { loadResumeTab, saveResumeTab } from './lib/resumeTab';
import { alertBeep, dueInfo, unlockAudio, upcomingOrders } from './lib/due';
import { sendToShopPrinter } from './lib/printQueue';
import { isUnhandledWebOrder, paymentLabel, statusLabel } from './lib/orderStatus';
import { isCookingOrder } from './lib/batches';
import { isLegacyOrder } from './lib/legacyOrder';
import {
  HomePage,
  OrdersPage,
  DeliveryPage,
  CookingPage,
  ReportPage,
  CustomersPage,
  CustomerActivityPage,
  MenuPage,
  InventoryPage,
  PrepPage,
  SettingsPage,
} from './pages';

// A1 (audit 06/12): nhắc lại đơn web chưa nhận mỗi 12 phút, chỉ trong "giờ mở quán".
// App chưa có dữ liệu giờ mở quán trong Cài đặt (R3 — Claude audit PR #114 đồng ý
// tạm dùng): lấy khung giờ phục vụ đã công bố của quán (đến lấy 06:00–21:00, giao
// 07:00–14:00) nới thành 05:00–21:30 cho ca chuẩn bị. Có giờ mở quán trong Cài đặt
// thì đọc từ đó thay hai hằng số này.
const REMIND_EVERY_MS = 12 * 60000;
const REMIND_FROM_HOUR = 5;
const REMIND_TO_HOUR = 21.5;

// Đơn web máy này đã tự in (giữ 300 đơn gần nhất), để tải lại app không in trùng
const PRINTED_KEY = 'restaurant-app.autoPrinted';
function readPrinted() {
  try {
    return new Set(JSON.parse(localStorage.getItem(PRINTED_KEY)) ?? []);
  } catch {
    return new Set();
  }
}
function savePrinted(set) {
  try {
    localStorage.setItem(PRINTED_KEY, JSON.stringify([...set].slice(-300)));
  } catch {
    // bộ nhớ đầy / chế độ ẩn danh: bỏ qua
  }
}

// Map id tab -> component hiển thị trong Main Content Area.
const PAGES = {
  home: HomePage,
  orders: OrdersPage,
  cooking: CookingPage,
  delivery: DeliveryPage,
  prep: PrepPage,
  report: ReportPage,
  customers: CustomersPage,
  activity: CustomerActivityPage,
  menu: MenuPage,
  inventory: InventoryPage,
  settings: SettingsPage,
};

// Chưa đăng nhập thì hiện màn hình nhập mã PIN; dữ liệu chỉ tải sau khi đăng nhập.
export default function App() {
  const auth = useAuth();
  if (auth.status === 'loading') {
    return <div className="flex min-h-screen items-center justify-center bg-page text-slate-500">Đang mở…</div>;
  }
  if (auth.status !== 'signedIn') {
    return (
      <PinLogin
        onLogin={auth.login}
        offlineError={auth.status === 'offline' ? auth.error : null}
        onRetry={auth.retry}
      />
    );
  }
  // key: đổi người đăng nhập thì tải lại từ đầu
  const shop = <Shop key={auth.account.id} account={auth.account} onLogout={auth.logout} />;
  // Dữ liệu kho chỉ chủ quán dùng: tải một lần cho cả app thay vì mỗi lần mở một trang
  return auth.account.role === 'owner' ? <InventoryProvider key={auth.account.id}>{shop}</InventoryProvider> : shop;
}

function Shop({ account, onLogout }) {
  // iOS: bàn phím đóng mà thanh menu dưới kẹt giữa màn hình → nhích cho về đáy (Paul 20/12)
  useKeyboardViewportFix();
  const isOwner = account.role === 'owner';
  // Quản lý: như nhân viên, thêm xem tiền tuần này và quản lý tài khoản nhân viên
  const isManager = account.role === 'manager';
  // Mở lại đúng mục đang xem nếu app vừa tự tải lại (cập nhật bản mới);
  // lần mở mới tinh vẫn vào màn hình chính như cũ
  const [activeTab, setActiveTab] = useState(() => loadResumeTab(Object.keys(PAGES)) ?? 'home');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const viewDir = useRef('forward');
  const {
    orders,
    ready: ordersReady,
    loadError,
    addOrder,
    updateOrder,
    setStatus,
    markOrder,
    setPaid,
    importOrders,
  } = useOrders(account);
  const { customers, saveCustomer, saveCustomerQuiet, importCustomers, updateCustomer, deleteCustomer } = useCustomers();
  const { menu, addItem, updateItem, deleteItem, moveItem, importMenu } = useMenu();

  // Mọi thay đổi trạng thái / thanh toán đều có "Hoàn tác" trong vài giây, phòng bấm nhầm
  const [toast, setToast] = useState(null);
  const dismissToast = useCallback(() => setToast(null), []);
  const changeStatus = (id, status) => {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    const before = order.status;
    setStatus(id, status);
    setToast({ label: `Đơn #${order.number}: ${statusLabel(status, order.type)}`, undo: () => setStatus(id, before) });
  };
  // Đơn online: "Đã nhận đơn" rồi "Đã nhắn xác nhận". Mỗi bước có Hoàn tác như đổi trạng thái.
  const markStep = (id, patch, label) => {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    const before = Object.fromEntries(Object.keys(patch).map((k) => [k, order[k] ?? null]));
    markOrder(id, patch);
    setToast({ label: `Đơn #${order.number}: ${label}`, undo: () => markOrder(id, before) });
  };
  const changePaid = (id, paid, method) => {
    const order = orders.find((o) => o.id === id);
    if (!order) return;
    const { paid: wasPaid, paymentMethod, paidAt } = order;
    setPaid(id, paid, method);
    const what = paid ? `Đã thanh toán${method ? ` · ${paymentLabel(method)}` : ''}` : 'Chưa thanh toán';
    setToast({ label: `Đơn #${order.number}: ${what}`, undo: () => setPaid(id, wasPaid, paymentMethod, paidAt) });
  };
  // Đánh dấu đã thu cho NHIỀU đơn cùng lúc (thẻ Công nợ ở Báo cáo): một toast
  // chung, Hoàn tác trả lại trạng thái thu của TẤT CẢ các đơn vừa đánh dấu.
  // Hàm cộng thêm — không đổi API của onSetPaid hiện có (B3, issue #89).
  const changePaidMany = (ids, method, label) => {
    const targets = ids.map((id) => orders.find((o) => o.id === id)).filter(Boolean);
    if (!targets.length) return;
    const before = targets.map((o) => ({ id: o.id, paid: o.paid, paymentMethod: o.paymentMethod, paidAt: o.paidAt }));
    for (const o of targets) setPaid(o.id, true, method);
    setToast({
      label: label ?? `Đã thu ${targets.length} đơn${method ? ` · ${paymentLabel(method)}` : ''}`,
      undo: () => {
        for (const b of before) setPaid(b.id, b.paid, b.paymentMethod, b.paidAt);
      },
    });
  };
  const { settings, updateSettings } = useSettings();
  useAlwaysOn(settings.keepAwake);
  useEffect(() => applyTheme(settings.theme), [settings.theme]);
  const now = useNow();
  // Quét toàn bộ đơn: chỉ tính lại khi đơn hoặc mốc giờ đổi (now nhảy mỗi 30 giây), render khác dùng lại
  const upcoming = useMemo(
    () => upcomingOrders(orders, now, 60, settings.webOrdering ?? null),
    [orders, now, settings.webOrdering],
  );

  // Kêu + rung một lần khi đơn vào mốc "còn ≤ 30 phút" và một lần nữa khi trễ giờ.
  // Lần đầu mở app chỉ ghi nhận các đơn đang gấp, không kêu.
  const notified = useRef(null);
  useEffect(() => {
    if (!ordersReady) return;
    const keys = orders.flatMap((o) => {
      const due = dueInfo(o, now, settings.webOrdering ?? null);
      return due ? [`${o.id}:${due.level}`] : [];
    });
    if (!notified.current) {
      notified.current = new Set(keys);
      return;
    }
    const fresh = keys.filter((k) => !notified.current.has(k));
    fresh.forEach((k) => notified.current.add(k));
    if (fresh.length && settings.dueSound) alertBeep();
  }, [orders, ordersReady, now, settings.dueSound, settings.webOrdering]);

  // Đơn khách đặt qua website: kêu + hiện thông báo nổi.
  // Đơn web còn "chưa nhận" (chờ xử lý, chưa ai bấm Nhận đơn) luôn được báo, kể cả đơn đến lúc app đang tắt
  // hoặc lúc mất mạng: mở app lên là kêu ngay, không để đơn nằm im trong danh sách.
  const [onlineAlerts, setOnlineAlerts] = useState([]);
  const seenOrders = useRef(null);
  useEffect(() => {
    if (!ordersReady) return;
    const unhandled = (o) => isUnhandledWebOrder(o);
    const first = !seenOrders.current;
    if (first) seenOrders.current = new Set();
    const freshAll = orders.filter((o) => !seenOrders.current.has(o.id));
    const fresh = freshAll.filter((o) => unhandled(o));
    orders.forEach((o) => seenOrders.current.add(o.id));
    // Máy được bật "Tự in bill": đơn mới tự ra bill ở quán. Nhớ đơn đã in trên máy này để tải lại app không in trùng;
    // đơn cũ hơn 1 ngày (lúc mới bật app) thì không tự in lại.
    // B4 (audit 06/12): in cả ĐƠN TAY còn đang chờ xử lý — trước đây chỉ đơn web.
    // Đơn tay do máy khác nhập (vd nghe điện thoại) cũng in ở máy bật Tự in này,
    // để bếp có bill ngay; đơn đã nấu xong / đã giao thì không in nữa.
    if (settings.autoPrint) {
      const printed = readPrinted();
      const toPrint = freshAll.filter((o) => {
        if (printed.has(o.id)) return false;
        if (unhandled(o)) return !first || Date.now() - new Date(o.createdAt).getTime() < 86400000;
        // Đơn tay (F4, Claude audit PR #115): LUÔN chỉ in đơn mới tạo < 1 ngày —
        // không riêng lần mở app đầu — và không in đơn sổ giấy / đơn nhập hàng loạt
        return (
          o.source !== 'web' &&
          o.status === 'pending' &&
          !isLegacyOrder(o) &&
          Date.now() - new Date(o.createdAt).getTime() < 86400000
        );
      });
      toPrint.forEach((o) => printed.add(o.id));
      savePrinted(printed);
      // Gửi lỗi (mất mạng): bỏ khỏi danh sách đã in để lần mở app sau thử lại; lỗi máy in hiện ở cảnh báo PrintStatus
      toPrint.forEach((o) =>
        sendToShopPrinter(o, settings.shopName).catch(() => {
          const again = readPrinted();
          again.delete(o.id);
          savePrinted(again);
        }),
      );
    }
    if (!fresh.length) return;
    alertBeep();
    setOnlineAlerts((list) => [...fresh.filter((o) => !list.some((a) => a.id === o.id)), ...list]);
  }, [orders, ordersReady, settings.autoPrint, settings.shopName]);
  // Đơn đã có người bấm Nhận đơn (máy này hay máy khác) / đã huỷ: tắt thông báo
  useEffect(() => {
    setOnlineAlerts((list) => {
      const next = list.filter((a) => {
        const o = orders.find((x) => x.id === a.id);
        return o && o.status === 'pending' && !o.receivedAt;
      });
      return next.length === list.length ? list : next;
    });
  }, [orders]);
  // Nhắc lại định kỳ (A1, audit 06/12): thông báo bị bấm X tắt, hoặc đơn đến lúc app
  // đang tắt, mà hộp thư vẫn còn đơn web CHƯA NHẬN thì cứ 12 phút hiện lại + kêu một
  // lần, chỉ trong giờ mở quán — đơn đêm được báo lại khi mở quán, không nằm im.
  // R1 (Claude audit PR #114): orders giữ trong REF và effect chỉ theo ordersReady,
  // để interval chạy đều 12 phút — trước đây effect theo [orders, ordersReady] nên
  // mỗi lần đơn thay đổi (sáng thứ Bảy: gần như từng phút) là đồng hồ đếm lại từ đầu
  // và không bao giờ nhắc.
  const ordersRef = useRef(orders);
  ordersRef.current = orders;
  useEffect(() => {
    if (!ordersReady) return undefined;
    const tick = () => {
      const t = new Date();
      const hour = t.getHours() + t.getMinutes() / 60;
      if (hour < REMIND_FROM_HOUR || hour >= REMIND_TO_HOUR) return;
      const unhandled = ordersRef.current.filter((o) => isUnhandledWebOrder(o));
      if (!unhandled.length) return;
      setOnlineAlerts((list) => {
        const missing = unhandled.filter((o) => !list.some((a) => a.id === o.id));
        if (!missing.length) return list;
        alertBeep();
        return [...missing, ...list];
      });
    };
    const timer = setInterval(tick, REMIND_EVERY_MS);
    return () => clearInterval(timer);
  }, [ordersReady]);
  // Chuông báo lặp lại mỗi 3,5 giây cho tới khi có người bấm vào thông báo để mở đơn (xác nhận),
  // kẻo nhân viên bận không nghe thấy. Bấm vào thông báo hoặc nút X sẽ tắt chuông.
  useEffect(() => {
    if (!onlineAlerts.length) return undefined;
    const timer = setInterval(alertBeep, 3500);
    return () => clearInterval(timer);
  }, [onlineAlerts.length]);
  // Lần chạm đầu tiên vào app mở khoá âm thanh của trình duyệt
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);
  // Tên tab hiện số đơn online chưa xem
  useEffect(() => {
    const base = document.title.replace(/^\(\d+\) /, '');
    document.title = onlineAlerts.length ? `(${onlineAlerts.length}) ${base}` : base;
  }, [onlineAlerts.length]);
  const dismissOnline = useCallback((id) => setOnlineAlerts((list) => list.filter((o) => o.id !== id)), []);
  // Đơn mà thông báo vừa dẫn tới: OrdersPage mở Chờ xử lý, cuộn tới và tô thẻ đơn đó
  const [focusOrderId, setFocusOrderId] = useState(null);
  const openOnlineOrder = (o) => {
    dismissOnline(o.id);
    // Bấm thông báo = đã nhận đơn luôn (B1): thẻ đơn mở ra chỉ còn nút chính "Xác nhận"
    if (!o.receivedAt) markStep(o.id, { receivedAt: new Date().toISOString() }, 'đã nhận đơn');
    setFocusOrderId(o.id);
    handleTabChange('orders');
  };

  // Sao lưu tất cả vào một file Excel và ghi lại thời điểm để nhắc sao lưu định kỳ
  const backupNow = async () => {
    await exportAll({ orders, customers, menu });
    updateSettings({ lastBackupAt: new Date().toISOString() });
  };

  // Tạo hoặc sửa đơn đều cập nhật luôn danh bạ khách hàng — kể cả khách KHÔNG có
  // SĐT (Paul báo 18/12/2026: luật cũ chỉ lưu khách có SĐT nên 37 khách thật,
  // VD C Thảo, tạo đơn mới gõ tên không ra). Khách không SĐT nhận diện theo tên
  // đã chuẩn hoá (customerKey), trùng tên tự gộp một bản.
  const rememberCustomer = (customer) => saveCustomer(customer);
  const createOrder = (order) => {
    addOrder(order);
    rememberCustomer(order.customer);
  };
  const editOrder = (id, order) => {
    const prev = orders.find((o) => o.id === id);
    updateOrder(id, order);
    // D-i (issue #113): sửa đơn KHÔNG cập nhật lastOrderAt của khách (chỉ tạo
    // đơn mới mới tính là một lần đặt hàng) — vẫn lưu tên / SĐT / địa chỉ mới.
    saveCustomerQuiet(order.customer);
    // Sửa món / số lượng / phí: hỏi in lại bill để bếp và khách có bill đúng
    const sig = (o) => JSON.stringify([o?.items, o?.shippingFee ?? 0, o?.discount ?? 0]);
    if (prev && sig(prev) !== sig(order) && window.confirm(`Đơn #${prev.number} đã đổi món. In lại bill?`)) {
      sendToShopPrinter({ ...prev, ...order, id, number: prev.number }, settings.shopName).catch(() =>
        window.alert('Chưa gửi được lệnh in. Kiểm tra mạng rồi bấm In bill trên thẻ đơn.'),
      );
    }
  };

  const counts = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'pending');
    const pendingDelivery = pending.filter((o) => o.type === 'delivery').length;
    // Badge tab Đơn ship = đúng số đơn shipper cần xử lý ngay trên trang Đơn ship:
    // đơn đã nấu xong chờ mang đi (done) + đơn đang đi giao (delivering) + đơn giao
    // không được cần xử lý (failed). Đơn giao còn Chờ xử lý / Chờ nấu KHÔNG hiện trên
    // trang Đơn ship nữa (issue #69) nên không đếm vào badge này (issue #79).
    const deliveringDelivery = orders.filter((o) => (o.status === 'delivering' || o.status === 'failed') && o.type === 'delivery').length;
    // Đơn giao đã nấu xong (done) cũng cần để mắt: chờ bấm "Đã mang đi" ngay trong trang Đơn ship (issue #69)
    const doneDelivery = orders.filter((o) => o.status === 'done' && o.type === 'delivery').length;
    // Hai trạm tách nhau: hộp thư đến (Chờ xử lý) chỉ đếm đơn web chưa xác nhận;
    // đơn đã xác nhận đếm ở badge mục Chờ nấu. pending* giữ nguyên nghĩa tổng đơn đang chờ cho các ô tổng quan.
    const cooking = pending.filter(isCookingOrder);
    const inbox = pending.filter((o) => !isCookingOrder(o));
    return {
      pendingPickup: pending.filter((o) => o.type !== 'delivery').length,
      pendingDelivery,
      pendingAll: pending.length,
      deliveryAction: deliveringDelivery + doneDelivery,
      inboxPickup: inbox.filter((o) => o.type !== 'delivery').length,
      inboxDelivery: inbox.filter((o) => o.type === 'delivery').length,
      inboxAll: inbox.length,
      cookingCount: cooking.length,
      // B5/F3: đơn đến lấy đã nấu xong đang chờ khách tới lấy — hiện trên chip
      // "Hoàn thành" và dòng phụ ô Tổng quan để không bị quên
      pickupReady: orders.filter((o) => o.type !== 'delivery' && o.status === 'done').length,
    };
  }, [orders]);

  const handleTabChange = (tab) => {
    const from = Math.max(0, NAV_ITEMS.findIndex((item) => item.id === activeTab));
    const to = Math.max(0, NAV_ITEMS.findIndex((item) => item.id === tab));
    viewDir.current = to >= from ? 'forward' : 'back';
    saveResumeTab(tab);
    setActiveTab(tab);
    setSidebarOpen(false);
  };

  // Báo cáo chỉ dành cho chủ quán
  const ActivePage = PAGES[!isOwner && (activeTab === 'report' || activeTab === 'inventory') ? 'home' : activeTab];
  // Chuông ở thanh trên = số đơn trong hộp thư đến (chưa nhận / chưa xác nhận), bấm vào là mở trạm Đơn hàng
  const pendingTotal = counts.inboxAll;

  return (
    <div className="min-h-screen">
      <a className="staff-skip" href="#noi-dung">
        Vào nội dung
      </a>
      <Sidebar
        activeTab={activeTab}
        onTabChange={handleTabChange}
        counts={counts}
        upcoming={upcoming}
        now={now}
        settings={settings}
        account={account}
        onLogout={onLogout}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="lg:pl-72">
        <TopBar
          activeTab={activeTab}
          pendingTotal={pendingTotal}
          onMenuClick={() => setSidebarOpen(true)}
          onBellClick={() => handleTabChange('orders')}
        />

        <main id="noi-dung" tabIndex={-1} className="mx-auto max-w-7xl p-4 pb-28 outline-none sm:p-6 sm:pb-28 lg:pb-6">
          {!ordersReady && (
            <p className="mx-auto mb-4 max-w-2xl rounded-2xl bg-card px-4 py-3 text-center text-sm text-slate-500">
              {loadError ? `Chưa tải được dữ liệu: ${loadError}. Đang thử lại…` : 'Đang tải dữ liệu…'}
            </p>
          )}
          <div key={activeTab} className="staff-view" data-dir={viewDir.current}>
          <PageErrorBoundary>
          <Suspense fallback={<p className="py-16 text-center text-slate-500">Đang mở…</p>}>
            <ActivePage
              account={account}
              isOwner={isOwner}
              isManager={isManager}
              dataReady={ordersReady}
              onLogout={onLogout}
              orders={orders}
              counts={counts}
              now={now}
              settings={settings}
              onUpdateSettings={updateSettings}
              onBackupNow={backupNow}
              customers={customers}
              menu={menu}
              onAddOrder={createOrder}
              onUpdateOrder={editOrder}
              onAddCustomer={saveCustomer}
              onUpdateCustomer={updateCustomer}
              onDeleteCustomer={deleteCustomer}
              onAddMenuItem={addItem}
              onUpdateMenuItem={updateItem}
              onDeleteMenuItem={deleteItem}
              onMoveMenuItem={moveItem}
              onImportMenu={importMenu}
              onImportOrders={importOrders}
              onImportCustomers={importCustomers}
              onSetStatus={changeStatus}
              onMarkStep={markStep}
              onPatchOrder={markOrder}
              onSetPaid={changePaid}
              onSetPaidMany={changePaidMany}
              onNavigate={handleTabChange}
              focusOrderId={focusOrderId}
              onFocusOrderDone={() => setFocusOrderId(null)}
            />
          </Suspense>
          </PageErrorBoundary>
          </div>
        </main>
        <BottomNav
          activeTab={activeTab}
          counts={counts}
          onTabChange={handleTabChange}
          onMore={() => setSidebarOpen(true)}
        />
        {/* Khung xếp chồng chung (A10/C4): thông báo đơn web ở trên, cảnh báo máy in
            ở dưới, cùng một cột — không còn cảnh hai hộp nổi che nhau / che nút bấm */}
        <div className="pointer-events-none fixed inset-x-0 top-[calc(4.5rem+env(safe-area-inset-top))] z-40 flex flex-col items-center gap-2 px-4 lg:pl-72">
          <OnlineOrderAlert alerts={onlineAlerts} onDismiss={dismissOnline} onOpen={openOnlineOrder} />
          <PrintStatus />
        </div>
        <UndoToast
          toast={toast}
          onUndo={() => {
            toast.undo();
            setToast(null);
          }}
          onDismiss={dismissToast}
        />
      </div>
    </div>
  );
}
