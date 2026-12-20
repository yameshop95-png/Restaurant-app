import { useEffect } from 'react';

// Lỗi iOS (Paul báo 20/12/2026, ảnh trang Báo cáo): sau khi bàn phím đóng, iPhone
// không trả khung màn hình về như cũ nên thanh menu dưới (fixed bottom-0) kẹt lơ
// lửng ở chỗ mép trên bàn phím cũ, nội dung vẫn cuộn bên dưới nó.
// Cách chữa: khi thấy bàn phím vừa đóng (ô nhập mất focus, hoặc vùng nhìn thấy cao
// trở lại), cuộn nhích 1px rồi trả lại — iOS tính lại khung màn hình và thanh menu
// về đúng đáy. Không đổi vị trí cuộn người dùng thấy. Máy không có lỗi thì vô hại.
const isTyping = (el) =>
  !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName ?? ''));

export function nudgeViewport(win = window) {
  // Về đúng vị trí cũ bằng scrollTo (không cộng trừ): ở cuối trang +1px bị chặn
  // nên -1px sau đó sẽ làm lệch 1px.
  const x = win.scrollX;
  const y = win.scrollY;
  win.scrollTo(x, y + 1);
  win.scrollTo(x, y);
}

// Gắn bộ theo dõi bàn phím vào cửa sổ; trả về hàm gỡ. Tách riêng để test không cần React.
export function attachKeyboardFix(win, delay = 300) {
  const vv = win.visualViewport;
  let timer = null;
  let shrunk = false;
  const later = () => {
    clearTimeout(timer);
    // Đợi iOS đóng xong bàn phím (hiệu ứng ~250ms) rồi mới nhích
    timer = setTimeout(() => {
      if (!isTyping(win.document?.activeElement)) nudgeViewport(win);
    }, delay);
  };
  const onFocusOut = (e) => {
    if (isTyping(e.target)) later();
  };
  const onResize = () => {
    // Vùng nhìn thấy thấp hơn hẳn cửa sổ = bàn phím đang mở; cao trở lại = vừa đóng
    const open = vv.height < win.innerHeight * 0.85;
    if (open) shrunk = true;
    else if (shrunk) {
      shrunk = false;
      later();
    }
  };
  win.addEventListener('focusout', onFocusOut);
  vv?.addEventListener('resize', onResize);
  return () => {
    clearTimeout(timer);
    win.removeEventListener('focusout', onFocusOut);
    vv?.removeEventListener('resize', onResize);
  };
}

export default function useKeyboardViewportFix() {
  useEffect(() => (typeof window === 'undefined' ? undefined : attachKeyboardFix(window)), []);
}
