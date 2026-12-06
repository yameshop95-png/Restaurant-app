// "Tuần bán / đợt thứ Bảy" DÙNG CHUNG (D-d, audit 06/12 — D2): trước đây
// Màn hình chính (lib/stats) và Phiếu làm hàng (lib/prep) hiểu "tuần này" là
// tuần Thứ 2 → Chủ nhật VỪA QUA, còn Báo cáo "Đợt này" (lib/currentRun) vào
// Chủ nhật đã nhảy sang thứ Bảy tuần sau — cùng một chữ "tuần này" mà mỗi
// màn một đợt. Nay cả ba nơi dùng chung helper này:
//
//   - Thứ 2 → thứ Bảy: đợt hiện tại là thứ Bảy của tuần này (kind 'current').
//   - Chủ nhật: đợt thứ Bảy vừa giao xong NGÀY HÔM QUA vẫn là một đợt cần
//     nhìn thấy (đối soát, thu tiền), đồng thời đợt tới là thứ Bảy tuần sau.
//     Helper trả CẢ HAI, ghi rõ kind + nhãn có ngày, để mỗi màn tự hiện cả
//     hai thay vì mỗi màn tự chọn một đợt như trước.
//
// Hàm thuần, không import lib khác (tránh vòng import): mốc Thứ 2 tính cùng
// thuật toán với startOfWeek ở lib/stats.
const DAY = 86400000;

const mondayOf = (now) => {
  const d = new Date(now);
  const daysSinceMonday = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - daysSinceMonday);
  return d;
};

const pad = (n) => String(n).padStart(2, '0');
export const saturdayLabel = (sat) => `Thứ 7 ${pad(sat.getDate())}/${pad(sat.getMonth() + 1)}`;

// Danh sách đợt liên quan tại thời điểm `now`: 1 phần tử (Thứ 2 → thứ Bảy),
// riêng Chủ nhật là 2 phần tử [vừa xong, sắp tới] theo thứ tự thời gian.
export function sellingSaturdays(now = new Date()) {
  const monday = mondayOf(now);
  const thisSat = new Date(monday.getTime() + 5 * DAY);
  if (now.getDay() === 0) {
    const nextSat = new Date(monday.getTime() + 12 * DAY);
    return [
      { saturday: thisSat, kind: 'just-finished', label: `Đợt vừa xong · ${saturdayLabel(thisSat)}` },
      { saturday: nextSat, kind: 'next', label: `Đợt tới · ${saturdayLabel(nextSat)}` },
    ];
  }
  return [{ saturday: thisSat, kind: 'current', label: `Đợt này · ${saturdayLabel(thisSat)}` }];
}

// Đợt "chính" tại `now`: Thứ 2 → thứ Bảy là thứ Bảy tuần này; Chủ nhật là
// thứ Bảy tuần sau (đợt đang nhận đơn — đúng quy ước cũ của currentRun).
export function primarySaturday(now = new Date()) {
  const runs = sellingSaturdays(now);
  return runs[runs.length - 1].saturday;
}
