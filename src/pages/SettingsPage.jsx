import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ClipboardList,
  Download,
  FileSpreadsheet,
  ImagePlus,
  Printer,
  Smartphone,
  Map as MapIcon,
  Route,
  Store,
  Sun,
  Trash2,
  Upload,
  Users,
  UtensilsCrossed,
  Volume2,
} from 'lucide-react';
import { BACKUP_REMINDER_DAYS, daysSinceBackup, readBackup } from '../lib/backup';
import { exportCustomers, importCustomersFile } from '../lib/customerExcel';
import { exportMenu, importMenuFile } from '../lib/menuExcel';
import { alertBeep } from '../lib/due';
import { exportOrders, importOrdersFile } from '../lib/orderExcel';
import { fuelCostPerKmOf, fuelPriceInfoOf } from '../lib/opsReport';
import { formatMoney } from '../lib/stats';
import { AccountCard, MoveLocalData, StaffManager } from '../components/StaffSettings';
import ShippingZonesSettings from '../components/ShippingZonesSettings';
import WebOrderingSettings from '../components/WebOrderingSettings';

// Một khối "Tải file Excel / Nhập từ Excel". `onExport` và `onImport` trả về câu thông báo khi xong.
function BackupSection({ icon: Icon, title, countText, description, exportLabel, canExport, onExport, onImport }) {
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const run = async (task) => {
    setBusy(true);
    setMessage(null);
    try {
      setMessage({ ok: true, text: await task() });
    } catch (err) {
      setMessage({ ok: false, text: err.message || 'Có lỗi xảy ra, thử lại nhé' });
    } finally {
      setBusy(false);
    }
  };

  const handleFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) run(() => onImport(file));
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
          <FileSpreadsheet size={22} />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">{title}</h2>
          <p className="flex items-center gap-1 text-sm text-slate-500">
            <Icon size={14} /> {countText}
          </p>
        </div>
      </div>

      <div className="space-y-3 px-5 py-4">
        <p className="text-sm text-slate-600">{description}</p>

        <button
          onClick={() => run(onExport)}
          disabled={busy || !canExport}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-blue-500 py-3.5 font-semibold text-white active:bg-blue-600 disabled:bg-slate-300 disabled:text-slate-500"
        >
          <Download size={19} /> {exportLabel}
        </button>

        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 py-3 font-semibold text-slate-700 active:bg-slate-50 disabled:opacity-50"
        >
          <Upload size={19} /> Nhập từ Excel
        </button>
        <input ref={fileRef} type="file" accept=".xlsx" onChange={handleFile} className="hidden" />

        {message && (
          <p
            className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${
              message.ok ? 'bg-slate-100 text-slate-800' : 'bg-red-50 text-red-600'
            }`}
          >
            {message.text}
          </p>
        )}
      </div>
    </section>
  );
}

// Thu nhỏ logo về 128×128 (cắt vuông giữa ảnh) để lưu gọn trong máy
function resizeLogo(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const size = 128;
      const side = Math.min(img.width, img.height);
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      canvas
        .getContext('2d')
        .drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, size, size);
      URL.revokeObjectURL(img.src);
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('Không đọc được ảnh này'));
    img.src = URL.createObjectURL(file);
  });
}

const inputClass =
  'w-full rounded-xl border border-slate-300 px-4 py-3 text-base outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function ShopInfo({ settings, onUpdateSettings }) {
  const fileRef = useRef(null);
  const [error, setError] = useState(null);

  const pickLogo = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setError(null);
      onUpdateSettings({ logo: await resizeLogo(file) });
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <section className="overflow-hidden rounded-3xl border border-slate-200 bg-card shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
          <Store size={22} />
        </div>
        <h2 className="font-bold text-slate-900">Thông tin quán</h2>
      </div>
      <div className="space-y-4 px-5 py-4">
        <div className="flex items-center gap-4">
          {settings.logo ? (
            <img src={settings.logo} alt="Logo quán" className="h-16 w-16 rounded-2xl object-cover" />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <ImagePlus size={26} />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="rounded-xl border-2 border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 active:bg-slate-50"
            >
              {settings.logo ? 'Đổi logo' : 'Chọn logo'}
            </button>
            {settings.logo && (
              <button
                onClick={() => window.confirm('Bỏ logo của quán? Bill và app sẽ không còn hiện logo.') && onUpdateSettings({ logo: null })}
                className="flex items-center gap-1 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 active:bg-red-100"
              >
                <Trash2 size={15} /> Bỏ logo
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" onChange={pickLogo} className="hidden" />
        </div>
        {error && <p className="text-sm font-semibold text-red-600">{error}</p>}
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">Tên quán</span>
          <input
            value={settings.shopName}
            onChange={(e) => onUpdateSettings({ shopName: e.target.value })}
            placeholder="VD: Phở Hà Nội"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">SĐT quán</span>
          <input
            type="tel"
            value={settings.shopPhone}
            onChange={(e) => onUpdateSettings({ shopPhone: e.target.value })}
            placeholder="Hiện ở cuối menu, bấm là gọi được"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">Địa chỉ quán</span>
          <input
            value={settings.shopAddress}
            onChange={(e) => onUpdateSettings({ shopAddress: e.target.value })}
            placeholder="Điểm xuất phát lộ trình giao khi không có GPS"
            className={inputClass}
          />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">Xe tiêu thụ (lít / 100 km)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.1"
            value={settings.fuelLitresPer100km ?? ''}
            onChange={(e) => onUpdateSettings({ fuelLitresPer100km: e.target.value === '' ? null : Number(e.target.value) })}
            placeholder="6.9"
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-slate-400">Xe dầu của quán: 55 lít chạy ~800 km = 6,9 lít/100 km</span>
        </label>
        {Number(settings.fuelPriceAuto?.centsPerLitre) > 0 && (
          <div className="rounded-2xl bg-slate-50 px-4 py-3">
            <label className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold text-slate-700">Dùng giá dầu tự động (Servo Saver)</span>
              <input
                type="checkbox"
                checked={settings.fuelPriceAutoEnabled !== false}
                onChange={(e) => onUpdateSettings({ fuelPriceAutoEnabled: e.target.checked })}
                className="h-5 w-5 shrink-0 accent-blue-500"
              />
            </label>
            <p className="mt-1.5 text-sm text-slate-600">
              Giá hiện tại: <b>{String(settings.fuelPriceAuto.centsPerLitre).replace('.', ',')}¢ / lít</b>
              {settings.fuelPriceAuto.fuelType ? ` · ${settings.fuelPriceAuto.fuelType}` : ''}
              {settings.fuelPriceAuto.station ? ` · ${settings.fuelPriceAuto.station}` : ''}
              {settings.fuelPriceAuto.priceUpdatedAt
                ? ` · giá ngày ${new Date(settings.fuelPriceAuto.priceUpdatedAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`
                : ''}
            </p>
            <p className="mt-1 text-xs text-slate-400">
              Nguồn giá: Service Victoria — Fair Fuel Open Data (giá công bố trễ khoảng 24 giờ, tự cập nhật mỗi ngày). Sửa giá tay bên dưới là app
              chuyển sang dùng giá tay.
            </p>
          </div>
        )}
        <label className="block">
          <span className="mb-1 block text-sm font-semibold text-slate-700">Giá dầu ($ / lít)</span>
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            value={settings.fuelPricePerLitre ?? ''}
            onChange={(e) =>
              onUpdateSettings({ fuelPricePerLitre: e.target.value === '' ? null : Number(e.target.value), fuelPriceAutoEnabled: false })
            }
            placeholder="2.50"
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-slate-400">Sửa khi giá dầu thay đổi</span>
        </label>
        <p className="-mt-1 text-xs font-semibold text-slate-500">
          ≈ {formatMoney(fuelCostPerKmOf(settings))} / km{fuelPriceInfoOf(settings).source === 'auto' ? ' (theo giá tự động)' : ''} — dùng để ước
          tính chi phí dầu ở thẻ Giao hàng trong Báo cáo.
        </p>
        <p className="text-xs text-slate-400">Tự lưu khi gõ, mọi máy trong quán đều thấy. Tên quán hiện ở menu và trong tin nhắn gửi shipper.</p>
      </div>
    </section>
  );
}

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
const isInstalled = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

function InstallApp() {
  const [prompt, setPrompt] = useState(() => window.__installPrompt ?? null);
  const [installed, setInstalled] = useState(isInstalled);

  useEffect(() => {
    const ready = () => setPrompt(window.__installPrompt);
    const done = () => setInstalled(true);
    window.addEventListener('installpromptready', ready);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('installpromptready', ready);
      window.removeEventListener('appinstalled', done);
    };
  }, []);

  const install = async () => {
    prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === 'accepted') setInstalled(true);
    window.__installPrompt = null;
    setPrompt(null);
  };

  return (
    <section className="rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <img src="/logo-round.svg" alt="" className="h-10 w-10 shrink-0" />
        <div>
          <h2 className="font-bold text-slate-900">Cài app ra màn hình chính</h2>
          <p className="text-sm text-slate-500">Có icon riêng, mở toàn màn hình, vẫn mở được khi mạng yếu</p>
        </div>
      </div>
      {installed ? (
        <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-800">
          ✓ Đang dùng app đã cài trên màn hình chính
        </p>
      ) : isIOS ? (
        <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>
            Mở trang này bằng <b>Safari</b>
          </li>
          <li>
            Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên) ở thanh dưới
          </li>
          <li>
            Kéo xuống, chọn <b>Thêm vào MH chính</b>, rồi bấm <b>Thêm</b>
          </li>
          <li>
            Mở app bằng icon cái bát trên màn hình chính và nhập mã PIN một lần nữa
          </li>
        </ol>
      ) : prompt ? (
        <button
          onClick={install}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-500 py-3 font-semibold text-white active:bg-orange-600"
        >
          <Smartphone size={18} /> Cài app
        </button>
      ) : (
        <p className="mt-3 text-sm text-slate-700">
          Trên Chrome: bấm menu <b>⋮</b> rồi chọn <b>Cài đặt ứng dụng</b> (hoặc <b>Thêm vào màn hình chính</b>).
        </p>
      )}
      <p className="mt-2 text-xs text-slate-400">
        Đơn, khách, thực đơn nằm trên máy chủ nên app đã cài và trang web thấy giống nhau.
        Tên dưới icon là tên quán bạn đặt ở trên.
      </p>
    </section>
  );
}

function MapsSettings({ settings, onUpdateSettings }) {
  const options = [
    ['apple', 'Apple Maps', 'Bản đồ có sẵn trên iPhone'],
    ['google', 'Google Maps', 'Cần cài app Google Maps'],
  ];
  return (
    <section className="rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
          <MapIcon size={22} />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">Ứng dụng bản đồ</h2>
          <p className="text-sm text-slate-500">Dùng khi bấm vào địa chỉ và khi mở lộ trình giao</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map(([id, label, hint]) => {
          const active = settings.mapsApp === id;
          return (
            <button
              key={id}
              onClick={() => onUpdateSettings({ mapsApp: id })}
              aria-pressed={active}
              className={`rounded-2xl border-2 px-3 py-2.5 text-left ${active ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}
            >
              <span className={`block font-semibold ${active ? 'text-blue-700' : 'text-slate-800'}`}>{label}</span>
              <span className="text-xs text-slate-500">{hint}</span>
            </button>
          );
        })}
      </div>
      {settings.mapsApp === 'apple' && (
        <p className="mt-2 text-xs text-slate-400">
          Lộ trình nhiều điểm trên Apple Maps cần iOS 18.4 trở lên. Máy cũ hơn hãy chọn Google Maps.
        </p>
      )}
      <p className="mt-1 text-xs text-slate-400">
        Link bản đồ trong tin nhắn gửi shipper cũng dùng ứng dụng này
        {settings.mapsApp === 'apple' && ' (shipper dùng Android sẽ mở bản đồ Apple trên trình duyệt)'}.
      </p>
    </section>
  );
}

// B7 (PR #113-4): cách xếp lộ trình chọn Ở ĐÂY, một lần cho mọi máy — màn Đơn
// ship hằng ngày không còn công tắc "Theo khu vực / Theo giờ hẹn" nữa.
// 'area' (mặc định): tối ưu "kịp giờ trước, ít km sau" — bên quán trước, qua sông
// sau, đơn nào sắp tới hạn chót thì đẩy lên trước (lib/route, planRouteByArea).
// 'time': xếp theo khung giờ hẹn như trước PR #112.
function RouteModeSettings({ settings, onUpdateSettings }) {
  const options = [
    ['area', 'Theo khu vực + giờ hẹn', 'Bên quán trước, qua sông sau; đơn sắp tới hạn được đẩy lên cho kịp giờ'],
    ['time', 'Theo giờ hẹn', 'Giờ sớm trước, trong khung tối ưu quãng đường'],
  ];
  const current = settings.routeMode === 'time' ? 'time' : 'area';
  return (
    <section className="rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-600">
          <Route size={22} />
        </div>
        <div>
          <h2 className="font-bold text-slate-900">Cách xếp lộ trình giao</h2>
          <p className="text-sm text-slate-500">Áp dụng cho màn Đơn ship trên mọi máy</p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {options.map(([id, label, hint]) => {
          const active = current === id;
          return (
            <button
              key={id}
              onClick={() => onUpdateSettings({ routeMode: id })}
              aria-pressed={active}
              className={`rounded-2xl border-2 px-3 py-2.5 text-left ${active ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}
            >
              <span className={`block font-semibold ${active ? 'text-blue-700' : 'text-slate-800'}`}>{label}</span>
              <span className="text-xs text-slate-500">{hint}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function AlertSettings({ settings, onUpdateSettings }) {
  return (
    <section className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
        <Volume2 size={22} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-slate-900">Âm báo giờ giao</h2>
        <p className="text-sm text-slate-500">Kêu + rung khi đơn còn 30 phút tới giờ giao và khi trễ giờ</p>
        <button onClick={alertBeep} className="mt-1 text-sm font-semibold text-blue-600">
          Nghe thử
        </button>
      </div>
      <button
        role="switch"
        aria-checked={settings.dueSound}
        aria-label="Âm báo giờ giao"
        onClick={() => onUpdateSettings({ dueSound: !settings.dueSound })}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${settings.dueSound ? 'bg-blue-500' : 'bg-slate-300'}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-card shadow transition-all ${settings.dueSound ? 'left-7' : 'left-1'}`}
        />
      </button>
    </section>
  );
}

// Giao diện sáng / tối, chọn riêng cho từng máy
function ThemeSettings({ settings, onUpdateSettings }) {
  return (
    <section className="rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <h2 className="font-bold text-slate-900">Giao diện</h2>
      <p className="text-sm text-slate-500">Sáng dễ đọc khi để máy gần cửa sổ hoặc ngoài trời. Chọn riêng cho từng máy.</p>
      <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="Giao diện">
        {[
          ['light', 'Sáng'],
          ['dark', 'Tối'],
        ].map(([id, label]) => (
          <button
            key={id}
            onClick={() => onUpdateSettings({ theme: id })}
            aria-pressed={(settings.theme ?? 'light') === id}
            className={`rounded-xl border-2 py-2.5 font-semibold ${
              (settings.theme ?? 'light') === id ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
    </section>
  );
}

// Máy để ở quán mở app cả ngày (iPad): giữ màn hình luôn sáng
function KeepAwakeSettings({ settings, onUpdateSettings }) {
  const supported = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  return (
    <section className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
        <Sun size={22} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-slate-900">Giữ màn hình luôn sáng</h2>
        <p className="text-sm text-slate-500">
          Bật trên máy để ở quán (iPad) để màn hình không tự tắt khi đang mở app. Nhớ cắm sạc.
          {!supported && ' Trình duyệt này chưa hỗ trợ, hãy đặt Tự động khoá = Không bao giờ trong Cài đặt của máy.'}
        </p>
      </div>
      <button
        role="switch"
        aria-checked={!!settings.keepAwake}
        aria-label="Giữ màn hình luôn sáng"
        onClick={() => onUpdateSettings({ keepAwake: !settings.keepAwake })}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${settings.keepAwake ? 'bg-blue-500' : 'bg-slate-300'}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-card shadow transition-all ${settings.keepAwake ? 'left-7' : 'left-1'}`}
        />
      </button>
    </section>
  );
}

// Tự in bill đơn website mới: chỉ bật trên 1 máy luôn mở app (ví dụ điện thoại / máy tính ở quán)
function AutoPrintSettings({ settings, onUpdateSettings }) {
  return (
    <section className="flex items-center gap-3 rounded-3xl border border-slate-200 bg-card px-5 py-4 shadow-sm">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-100 text-orange-600">
        <Printer size={22} />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-bold text-slate-900">Tự in bill đơn online</h2>
        <p className="text-sm text-slate-500">
          Khi khách đặt trên website, bill tự ra máy in ở quán. Chỉ bật ở <b>1 máy</b> luôn mở app, bật ở nhiều máy
          thì bill sẽ in trùng.
        </p>
      </div>
      <button
        role="switch"
        aria-checked={!!settings.autoPrint}
        aria-label="Tự in bill đơn online"
        onClick={() => onUpdateSettings({ autoPrint: !settings.autoPrint })}
        className={`relative h-8 w-14 shrink-0 rounded-full transition ${settings.autoPrint ? 'bg-blue-500' : 'bg-slate-300'}`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-card shadow transition-all ${settings.autoPrint ? 'left-7' : 'left-1'}`}
        />
      </button>
    </section>
  );
}

function backupStatus(lastBackupAt) {
  const days = daysSinceBackup(lastBackupAt);
  if (days == null) return 'Chưa sao lưu lần nào';
  if (days === 0) return 'Sao lưu gần nhất: hôm nay';
  return `Sao lưu gần nhất: ${days} ngày trước${days >= BACKUP_REMINDER_DAYS ? ' – nên sao lưu lại' : ''}`;
}

// Nhân viên chỉ thấy phần cài đặt riêng của máy mình; thông tin quán, mã PIN, sao lưu là của chủ quán
export default function SettingsPage({
  account,
  isOwner,
  isManager,
  dataReady,
  onLogout,
  orders,
  customers,
  menu,
  settings,
  onUpdateSettings,
  onBackupNow,
  onImportOrders,
  onImportCustomers,
  onImportMenu,
  onAddMenuItem,
}) {
  return (
    <div className="staff-stagger mx-auto max-w-2xl space-y-5">
      <AccountCard account={account} onLogout={onLogout} />
      {isOwner && dataReady && (
        <MoveLocalData
          menu={menu}
          settings={settings}
          onImportOrders={onImportOrders}
          onImportCustomers={onImportCustomers}
          onImportMenu={onImportMenu}
          onAddMenuItem={onAddMenuItem}
          onUpdateSettings={onUpdateSettings}
        />
      )}
      {isOwner && <ShopInfo settings={settings} onUpdateSettings={onUpdateSettings} />}
      {isOwner && <WebOrderingSettings settings={settings} onUpdateSettings={onUpdateSettings} />}
      {isOwner && <ShippingZonesSettings settings={settings} onUpdateSettings={onUpdateSettings} />}
      {(isOwner || isManager) && <StaffManager account={account} />}
      <InstallApp />
      {isOwner && <RouteModeSettings settings={settings} onUpdateSettings={onUpdateSettings} />}
      <MapsSettings settings={settings} onUpdateSettings={onUpdateSettings} />
      <AlertSettings settings={settings} onUpdateSettings={onUpdateSettings} />
      <AutoPrintSettings settings={settings} onUpdateSettings={onUpdateSettings} />
      <ThemeSettings settings={settings} onUpdateSettings={onUpdateSettings} />
      <KeepAwakeSettings settings={settings} onUpdateSettings={onUpdateSettings} />

      {isOwner && (
        <>
      <BackupSection
        icon={Archive}
        title="Sao lưu tất cả (1 file Excel)"
        countText={backupStatus(settings.lastBackupAt)}
        description={`Dữ liệu đã lưu trên máy chủ dùng chung; file Excel là bản dự phòng. Mỗi tuần tải 1 file gồm đơn hàng, khách hàng và thực đơn (3 sheet), rồi cất vào Google Drive, Zalo hoặc email. Khi có sự cố, chọn "Nhập từ Excel" với file đó để khôi phục tất cả. App sẽ nhắc nếu quá ${BACKUP_REMINDER_DAYS} ngày chưa sao lưu.`}
        exportLabel="Tải file sao lưu"
        canExport={orders.length + customers.length + menu.length > 0}
        onExport={async () => {
          await onBackupNow();
          return `Đã tải file sao lưu: ${orders.length} đơn, ${customers.length} khách, ${menu.length} món`;
        }}
        onImport={async (file) => {
          const data = await readBackup(file);
          const parts = [];
          if (data.orders) parts.push(`${onImportOrders(data.orders)} đơn mới`);
          if (data.customers) {
            const added = onImportCustomers(data.customers);
            parts.push(`${added} khách mới (cập nhật ${data.customers.length - added})`);
          }
          if (data.menu) {
            const added = onImportMenu(data.menu);
            parts.push(`${added} món mới (cập nhật ${data.menu.length - added})`);
          }
          return `Đã khôi phục: ${parts.join(', ')}`;
        }}
      />

      <details className="rounded-3xl bg-card px-1 py-1">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-600">
          Sao lưu / khôi phục từng phần
        </summary>
        <div className="space-y-4 pb-1">
          <BackupSection
            icon={ClipboardList}
            title="Sao lưu đơn hàng (Excel)"
            countText={`Đang lưu ${orders.length} đơn`}
            description="Gồm tất cả đơn (cả đơn đã huỷ): khách, giờ giao, ghi chú, trạng thái, thanh toán và từng món. Khi nhập lại, chỉ thêm các đơn chưa có trong app, đơn đã có giữ nguyên."
            exportLabel="Tải file Excel đơn hàng"
            canExport={orders.length > 0}
            onExport={async () => {
              await exportOrders(orders);
              return `Đã tải file Excel gồm ${orders.length} đơn`;
            }}
            onImport={async (file) => {
              const list = await importOrdersFile(file);
              if (!list.length) throw new Error('File không có đơn nào');
              const added = onImportOrders(list);
              return `Đã đọc ${list.length} đơn trong file: thêm mới ${added}, bỏ qua ${list.length - added} đơn đã có`;
            }}
          />

          <BackupSection
            icon={Users}
            title="Sao lưu khách hàng (Excel)"
            countText={`Đang lưu ${customers.length} khách hàng`}
            description="Gồm tên, số điện thoại và địa chỉ. Khi nhập lại, khách trùng SĐT được cập nhật, không bị nhân đôi."
            exportLabel="Tải file Excel khách hàng"
            canExport={customers.length > 0}
            onExport={async () => {
              await exportCustomers(customers);
              return `Đã tải file Excel gồm ${customers.length} khách hàng`;
            }}
            onImport={async (file) => {
              const list = await importCustomersFile(file);
              if (!list.length) throw new Error('File không có khách hàng nào');
              const added = onImportCustomers(list);
              return `Đã đọc ${list.length} khách trong file: thêm mới ${added}, cập nhật ${list.length - added}`;
            }}
          />

          <BackupSection
            icon={UtensilsCrossed}
            title="Sao lưu thực đơn (Excel)"
            countText={`Đang có ${menu.length} món`}
            description="Gồm tên món, giá và trạng thái Còn/Hết, theo đúng thứ tự trong app. Khi nhập lại, thực đơn được xếp theo thứ tự trong file và món trùng tên được cập nhật giá, không bị nhân đôi."
            exportLabel="Tải file Excel thực đơn"
            canExport={menu.length > 0}
            onExport={async () => {
              await exportMenu(menu);
              return `Đã tải file Excel gồm ${menu.length} món`;
            }}
            onImport={async (file) => {
              const items = await importMenuFile(file);
              if (!items.length) throw new Error('File không có món nào');
              const added = onImportMenu(items);
              return `Đã đọc ${items.length} món trong file: thêm mới ${added}, cập nhật ${items.length - added}`;
            }}
          />
        </div>
      </details>
        </>
      )}
    </div>
  );
}
