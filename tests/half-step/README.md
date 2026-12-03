# Test bước 0,5 kg — Bánh cuốn & Bánh ướt (Paul, 3/12/2026)

Chạy: `npm run test:halfstep`

Khách hay đặt 0,5 kg hoặc 1,5 kg bánh cuốn / bánh ướt, nhưng nút +/− ở form
nhận đơn chỉ đi bước 1. Bản sửa: hai món này (nhận diện bằng `dishKey`) đi
bước 0,5 kg; mọi món khác giữ bước 1 — kể cả Bánh Chưng/Bánh Tét (cũng bán
theo ký nhưng là bánh nguyên cái). Dòng giá của hai món hiện thêm
"/ 1 kg · đặt được 0,5 kg" để nhân viên biết.

Suite kiểm: `qtyStepOf` với các tên món (kể cả tên kèm định lượng), phép cộng
trừ 0,5 không sinh số lẻ float, bản render SSR của form (gợi ý chỉ hiện ở hai
món), và khoá nguồn nút +/−.
