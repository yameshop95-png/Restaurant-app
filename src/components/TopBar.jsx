import { Bell, Check, ChevronDown, CloudOff, Info, Loader2, Menu, RefreshCw, TriangleAlert, X } from 'lucide-react';
import { useState } from 'react';
import useSyncStatus from '../hooks/useSyncStatus';
import { requestResync } from '../lib/resync';
import { clearError, clearNotice, retrySync } from '../lib/sync';
import { NAV_ITEMS } from './navigation';

// Trạng thái lưu lên máy chủ: chỉ hiện khi đang gửi, mất mạng, bị từ chối hoặc có thông báo xung đột
function SyncBadge() {
  const { pending, offline, error, notice } = useSyncStatus();
  // A7 (issue #113): bấm vào dòng đỏ mở hộp có 2 nút rõ ràng — trước đây bấm vào
  // là bỏ thay đổi luôn sau 1 chạm (D10), rất dễ bấm nhầm mất dữ liệu.
  const [errorOpen, setErrorOpen] = useState(false);
  if (offline) {
    return (
      <button
        onClick={retrySync}
        className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800"
      >
        <CloudOff size={15} className="shrink-0" /> Mất mạng · {pending} chưa lưu · Thử lại
      </button>
    );
  }
  if (error) {
    return (
      <div className="relative">
        <button
          onClick={() => setErrorOpen((v) => !v)}
          className="flex max-w-[60vw] items-center gap-1.5 rounded-full bg-red-100 px-3 py-1.5 text-left text-xs font-semibold text-red-700"
        >
          <TriangleAlert size={15} className="shrink-0" />
          <span className="truncate">Không lưu được: {error}</span>
          <ChevronDown size={14} className="shrink-0" />
        </button>
        {errorOpen && (
          <div className="absolute right-0 top-full z-30 mt-2 w-72 rounded-2xl border border-red-200 bg-card p-3 shadow-xl">
            <p className="text-xs font-semibold text-red-700">Có thay đổi chưa lưu được lên máy chủ.</p>
            <p className="mt-1 break-words text-xs text-slate-500">{error}</p>
            <div className="mt-3 flex gap-2">
              <button
                onClick={() => {
                  retrySync();
                  setErrorOpen(false);
                }}
                className="flex-1 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white"
              >
                Thử lại
              </button>
              <button
                onClick={() => {
                  if (window.confirm('Bỏ hẳn các thay đổi chưa lưu được? Phần thay đổi đó sẽ mất.')) {
                    clearError();
                    setErrorOpen(false);
                  }
                }}
                className="flex-1 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700"
              >
                Bỏ thay đổi
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }
  if (notice) {
    // A6: một thao tác bị bỏ vì máy khác đã đổi đơn trước — thông báo, không phải lỗi
    return (
      <span className="flex max-w-[60vw] items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1.5 text-left text-xs font-semibold text-amber-800">
        <Info size={15} className="shrink-0" />
        <span className="truncate">{notice}</span>
        <button onClick={clearNotice} aria-label="Đóng thông báo" className="shrink-0">
          <X size={14} />
        </button>
      </span>
    );
  }
  if (pending) {
    return (
      <span className="flex items-center gap-1 text-xs text-slate-400">
        <Loader2 size={14} className="animate-spin" /> Đang lưu
      </span>
    );
  }
  return null;
}

// Nút đồng bộ tay (ý Paul 25/11): lúc app mở chậm hoặc số liệu chưa cập nhật, bấm để
// đẩy nốt thay đổi chưa gửi lên máy chủ rồi tải lại toàn bộ dữ liệu mới nhất xuống.
// Đang chạy thì icon quay; xong thì hiện dấu tick xanh 2 giây.
function ResyncButton() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const onClick = async () => {
    if (busy) return;
    setBusy(true);
    setDone(false);
    try {
      retrySync();
      await requestResync();
    } finally {
      setBusy(false);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    }
  };
  return (
    <button
      onClick={onClick}
      disabled={busy}
      className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 disabled:opacity-70"
      aria-label="Đồng bộ lại dữ liệu"
      title="Đồng bộ lại dữ liệu"
    >
      {done && !busy ? (
        <Check size={22} className="text-emerald-500" />
      ) : (
        <RefreshCw size={22} className={busy ? 'animate-spin' : ''} />
      )}
    </button>
  );
}

// Header cố định phía trên vùng nội dung: tiêu đề tab + chuông thông báo.
export default function TopBar({ activeTab, pendingTotal, onMenuClick, onBellClick }) {
  const current = NAV_ITEMS.find((item) => item.id === activeTab);

  return (
    <header className="staff-chrome sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200 bg-card px-4 sm:px-6">
      <button
        onClick={onMenuClick}
        className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 lg:hidden"
        aria-label="Mở menu"
      >
        <Menu size={22} />
      </button>

      <h1 className="truncate text-lg font-semibold text-slate-800">{current?.label}</h1>

      <div className="ml-auto">
        <SyncBadge />
      </div>

      <ResyncButton />

      <button
        onClick={onBellClick}
        className="relative flex h-11 w-11 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100"
        aria-label={`${pendingTotal} đơn chờ xử lý`}
      >
        <Bell size={22} />
        {pendingTotal > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-red-500 px-1 text-[13px] font-bold leading-none text-white ring-2 ring-card">
            {pendingTotal > 99 ? '99+' : pendingTotal}
          </span>
        )}
      </button>
    </header>
  );
}
