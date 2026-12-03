# Test bước 0,5 kg — Bánh cuốn & Bánh ướt (Paul, 3/12/2026)

Chạy: `npm run test:halfstep`

Khách hay đặt 0,5 kg hoặc 1,5 kg bánh cuốn / bánh ướt, nhưng nút +/− chỉ đi
bước 1. Quy tắc dùng chung ở `src/lib/qtyStep.js` (nhận diện bằng `dishKey`):
hai món này đi bước 0,5 kg; mọi món khác giữ bước 1 — kể cả Bánh Chưng/Bánh
Tét (cũng bán theo ký nhưng là bánh nguyên cái).

Áp dụng ở ba nơi:
- Form nhận đơn trong app (`NewOrderSheet`): nút +/− theo bước của món, dòng
  giá hiện thêm "/ 1 kg · đặt được 0,5 kg".
- Website (`QtyControl` ở thẻ món/trang món, `Stepper` ở trang thanh toán,
  nút gợi ý thêm món): cùng bước 0,5; trang món hiện chú thích `t.halfKg`.
- Máy chủ (`sql/web_order_dedupe.sql`): `place_web_order` nhận `qty` dạng
  numeric theo bước 0,5 (trước đây ép về int, đơn 0,5 kg sẽ lỗi hoặc bị làm
  tròn). **File SQL phải được chạy lại trên DB thật (cần Paul OK riêng) TRƯỚC
  khi gộp PR** — hàm mới tương thích ngược với website cũ (đơn số nguyên vẫn
  chạy), còn website mới gửi 0,5 sang hàm cũ sẽ bị từ chối.

Suite kiểm: `qtyStepOf`/`qtyStepForName` với các tên món (kể cả tên kèm định
lượng), phép cộng trừ 0,5 không sinh số lẻ float, bản render SSR của form app
(gợi ý chỉ hiện ở hai món), và khoá nguồn nút +/− ở app, website và file SQL.
