# Nhật ký bàn giao của James → Claude

> File này do **James** (trợ lý của Paul trên Muse) duy trì trong repo để **Claude** nắm được
> những gì James đã làm, quyết định nào đã chốt, và việc gì còn mở — tránh làm trùng hoặc mâu thuẫn nhau.
> Cập nhật lần cuối: 22/12/2026 (sau PR #140 — Đơn ship mở riêng địa chỉ từng đơn, một nút cả lộ trình)
> Quy ước chung: kiểm tra main mới nhất trước khi làm (hai bên làm song song);
> thay đổi của James đi qua PR nháp (build + test đạt), **báo Paul trước; Paul OK mới merge** — Paul đã
> chốt lại quy ước này tối 21/11 (câu "tự merge luôn" cùng tối đã được anh rút lại, đừng dùng).

---

## 1. Đã merge vào main

| PR | Nội dung | Merge commit |
|----|----------|--------------|
| #23 | Chuông đơn web: mẫu chuông thật (Freesound, CC0), lặp mỗi 3,5 giây tới khi nhân viên bấm Nhận/X; synth 4 tiếng chỉ còn là dự phòng | `5a0ffc9` |
| #38 | Hàng đợi đồng bộ offline lưu bền trong IndexedDB (store `sync`), sống sót khi đóng app/đăng xuất; op bị server từ chối được giữ lại kèm nút thử lại/bỏ qua ở TopBar | `a892988` |
| #39 | Gộp sự kiện realtime trong cửa sổ 400 ms; memo hoá tổng hợp ở Home | `234dbaf` |
| #40 | Cache danh sách chuyển sang lưu từng dòng (IndexedDB v3, store `rows`): sửa 1 dòng chỉ ghi 1 dòng (~286 ms → ~20 ms ở 30k dòng) | `4bea0f1` |
| #43 | Thẻ **Báo cáo Hiệu suất Tuần** ở mục Báo cáo (lãi gộp theo kênh web/tại quán, tổng đơn, đơn ≥ $50, doanh thu) + **xoá hẳn biểu đồ "Lợi nhuận theo tuần" khỏi Màn hình chính** (xoá cả file `WeeklyProfitChart.jsx`) | `099f41d` |
| #44 | (A) Thẻ lãi theo món ở Báo cáo — **đã bị PR #45 gỡ** (xem mục 3); (B) mục tiêu lãi tuần trong thẻ Hiệu suất — **đã bị PR #45 thay bằng mục tiêu tự động** | `caf1ee6` |
| #45 | 6 mục: tỉ lệ đơn huỷ; thẻ khách mới/quay lại; **mục tiêu lãi tự động theo dữ liệu**; thẻ nhịp tuần trong tháng; gỡ thẻ lãi theo món trùng ở Báo cáo; thêm biên lãi % ở Inventory | `79ced7e` |
| #46 | Thẻ **Hoạt Động Khách Hàng Website** ở tab Customer Active (xem mục 3) + tracker web thu thêm: mã khách bền, nguồn truy cập, thiết bị, múi giờ, lượt xem theo trang + `sql/customer_activity.sql` mở rộng (cột mới + khoá `insights`; **Paul đã chạy SQL trên Supabase ngày 2026-11-20**) + gỡ khối thống kê tỉ lệ theo kỳ cũ ở giữa trang (số hôm nay/7 ngày đã gộp vào thẻ mới) | `253add7` |
| #47 | **Nới rộng bố cục + sửa tooltip biểu đồ** (xem mục 3): Báo cáo/Customer Active/Kho trải hết bề ngang ở màn ≥1024px; tooltip biểu đồ chuyển sang component chung `ChartTip` — tách theo từng tầng, bỏ tooltip native của trình duyệt | `41460ff` |
| #48 | Thẻ **Chốt ca hôm nay** ở Home thành **donut vòng liền mạch** (số liệu `dailyCollection` giữ nguyên) + **dời thẻ lên trên cùng Home**; toán lát ở `src/lib/donut.js` | `cb37b57` |
| #50 | Thẻ **Tiền tuần này** ở Home thành **donut lát bo tròn + khe hở** theo hình mẫu của Paul (tâm = tổng tuần; vòng: Đã thanh toán / Chưa thanh toán từ `summarize()`) + mở rộng `donut.js` thêm `drawLength`/`drawOffset`. **Đây là bản dựng lại của PR #49** trên main sau #48 (xem mục 2) — nội dung y hệt | `62d51d0` |
| #51 | Bỏ 2 ô riêng **Đã/Chưa thanh toán** ở mục Tổng tuần này (Home) vì trùng số liệu với chú thích của donut Tiền tuần này (PR #50) — chỉ bỏ hiển thị, không đụng `stats` | `96892da` |
| #52 | **Quy trình giao hàng GĐ1** (quyết định thiết kế ở mục 3): trạng thái `delivering` "Đang giao" cho đơn giao + nút "Đã mang đi"/"Đã giao xong" + chip cảnh báo thiếu địa chỉ/giờ giao; `RoutePlanner` chỉ hiện đơn đang giao, chỉ đường từng chặng, Apple Maps mặc định / Google Maps phụ; badge Đơn ship đếm cả đơn đang giao | `f03037b` |
| #53 | **Quy trình giao hàng GĐ2** (mục 3): bộ lọc **"Chờ nấu"** ở Đơn hàng + module `src/lib/batches.js` tự gom đợt giao (tối đa 15 đơn/ngày) + mục **"Đơn trễ"** riêng + tiến độ và thẻ tóm tắt chuyến ở `RoutePlanner`; thêm `test:batches` (29) | `c1223a9` |
| #54 | **Tách trạm Chờ xử lý / Chờ nấu + mục Chờ nấu riêng** (mục 3): `isInboxOrder` trong `batches.js` — mỗi đơn chờ thuộc đúng MỘT trạm; trang `CookingPage` khoá `fixedFilter="cooking"`, mục Chờ nấu ở menu trái + tab ghim thứ 5 + ô trang chủ, badge `cookingCount`; badge/banner hộp thư đến đếm theo trạm inbox; `test:batches` mở rộng lên 45 | `07b8af4` |
| #55 | **Sửa 2 lỗi nghiêm trọng** (mô phỏng 100 đơn): đóng dấu `shippedAt` ở `setStatus` (`useOrders.js`) + tiến độ/đối soát chuyến chỉ tính đơn giao hôm nay (`isShippedToday`); link lộ trình chia đoạn `routeSegments` (`geo.js`) cho nút mở lộ trình + tin nhắn shipper; thêm `test:routelinks` (33) | `f75b56f` |
| #56 | **Bỏ "Lộ trình giao" khỏi tab Đơn hàng** (ý Paul: muốn xem lộ trình thì qua Đơn ship): cờ `routeAllowed = fixedType === 'delivery'` trong `OrdersPage.jsx` — thanh Danh sách/Lộ trình và `RoutePlanner` chỉ còn render ở trang Đơn ship; bên Đơn hàng luôn ở dạng danh sách, chip trạng thái + nút trên thẻ đơn giữ nguyên; Đơn ship không đổi | `4483ca1` |
| #57 | **Lưu toạ độ lên đơn** (sửa vấn đề 1 của mô phỏng 150 đơn — nhãn đợt lệch theo cache từng máy): trường `geo {lat,lng,zone,for}` trên đơn (data JSON, không migration; `for` = địa chỉ của toạ độ, sửa địa chỉ thì tự hết hiệu lực); lib mới `src/lib/orderGeo.js` (`storedGeoOf`/`geoRecordFor`); OrdersPage tính đợt **chỉ từ toạ độ trên đơn** + effect nền tự tra/ghi toạ độ cho đơn giao đang hoạt động qua prop `onPatchOrder` (= `markOrder` thầm lặng, thêm ở `App.jsx`); `RoutePlanner` ưu tiên toạ độ trên đơn, tra được thì ghi lại; test mới `test:ordergeo` 13/13; mô phỏng lại: lệch đợt 70/87 → **0/87** | `979ab9f` |
| #58 | **Tách xác nhận đơn khỏi nhắn tin** (Paul báo: PC không có SMS nên đơn web nhận trên PC không xác nhận được — `confirmedAt` trước đây chỉ ghi khi gửi/copy tin trong khung nhắn, đơn kẹt ở Chờ xử lý, không qua Chờ nấu, không Hoàn thành được): bước "Đã nhận · chưa xác nhận" có 2 nút riêng **Nhắn khách** / **Xác nhận đơn** (ghi `confirmedAt` ngay); gửi/copy tin xác nhận ghi thêm trường `messagedAt` (đơn chưa xác nhận thì nhắn vẫn tự xác nhận như trước, không ghi đè mốc đã có); chip **"Chưa nhắn khách"** (`needsCustomerMessage` ở `orderStatus.js`) trên đơn web đã xác nhận mà chưa máy nào nhắn, để điện thoại nhắn bù; test:routelinks 39/39 | `865c1e5` |
| #59 | **Lộ trình giao hiện mọi đơn đang giao** (Paul báo: bấm "Đã mang đi" cho đơn hẹn ngày mai — vd đơn test CN 22/11 thử tối thứ Bảy — mà Lộ trình giao trống, vì `RoutePlanner` lọc `isTodayOrEarlier`): bỏ hẳn bộ lọc ngày, `active` = mọi đơn `delivering`; thêm dòng giải thích khi chưa có đơn đang giao; `slotOf` (`lib/route.js`) ghi thêm ngày vào nhãn khung của ngày khác hôm nay (vd "08:00 – 08:30 · CN 22/11") — batches truyền now = đầu ngày giao nên nhãn đợt không đổi; test:routelinks 45/45, batches 45/45. Vòng giao của Paul: giao đơn đầu → "Đã giao xong" → đơn rời danh sách, đơn kế tự lên số 1 → bấm địa chỉ đi tiếp | `0194484` |
| #60 | **wodovn.xyz mở thẳng web khách** (Paul gõ wodovn.xyz thấy màn hình PIN vì trang gốc `/` là app nhân viên; anh chốt cách nhẹ thay vì tách hẳn 2 địa chỉ): chỉ thêm khối `redirects` vào `vercel.json` — 2 luật có điều kiện host (www.wodovn.xyz và wodovn.xyz, path `/` → `/order`, 307 tạm thời để trình duyệt không ghi nhớ cứng); redirects của Vercel chạy trước filesystem nên thắng index.html ở `/`; địa chỉ cũ vercel.app không khớp host nên app nhân viên nguyên vẹn; không đụng code/PIN/tiền/in bill. Kiểm chứng live sau merge: www.wodovn.xyz/ → 307 → /order (200, đúng web khách), wodovn.xyz/ → 308 → www → /order, app ở vercel.app vẫn 200 không chuyển hướng. Tên miền: mua ở Namecheap 22/11/2026, hết hạn 22/11/2028, **auto-renew TẮT** (kế hoạch: chuyển đăng ký về Vercel trước hạn); DNS tại Namecheap: A `@` → 216.198.79.1, CNAME `www` → f929fa1421736112.vercel-dns-017.com; phía Vercel apex 308 → www (Production) | `64e06c4` |
| #61 | **Sửa canonical/SEO trỏ nhầm sang vercel.app** (Paul phát hiện 23/11): `src/site/lib.js` — `SITE_URL` mặc định còn là domain vercel.app (biến `VITE_SITE_URL` không được đặt trên Vercel) nên canonical, og:url, sitemap (cả 28 URL) và JSON-LD đều khai domain cũ, Google có thể index bản vercel.app thay vì wodovn.xyz; đổi mặc định thành `https://www.wodovn.xyz` (đúng ghi chú sẵn trong code). Kiểm chứng: build PASS, 10 test suite PASS, dist không còn bất kỳ tham chiếu vercel.app nào; live sau merge: canonical + og:url của /order và /order/menu đều wodovn.xyz, sitemap toàn wodovn.xyz, app nhân viên vẫn 200 | `1be3858` |
| #84 | **Gói Báo cáo PR 1 (issue #80)**: lib chung `src/lib/dishKey.js` + `src/lib/saleDate.js` — doanh thu/đơn/món theo **tuần giao** (deliverAt ?? createdAt); summarize/forecast weeklySeries/reportInsights/languageReport/nowcast cùng một cách gộp món; sửa A1 audit (HomePage maxQty lấy max thật trên weekItems) | `0039d6f` |
| #85 | **Issue #79**: badge Đơn ship đếm `deliveryAction` (done + delivering + failed); khối "Nấu xong, chờ mang đi" xếp theo thứ tự planRouteByArea + số thứ tự; ẩn nút "Tạo đơn" ở trang ship; Claude dời `test:shippage` lên đầu khối scripts để tránh xung đột package.json (A6) | `543328d` |
| #86 | **Gói Báo cáo PR 2 (issue #81)**: Báo cáo chia 3 tab con **Đợt này / Theo kỳ / Khách & món** (mặc định Theo kỳ ở PR này), đổi tên "Dự báo doanh thu", bảng Tổng món 2 hàng ở <640px, vuốt ngang đổi tab (useSwipe), dọn comment cũ ở WeeklyPerformanceCard | `087985d` |
| #87 | **Gói Báo cáo PR 3 (issue #82)**: tab Đợt này — `src/lib/currentRun.js` (pace so 4 đợt trước, tiến độ đợt 6 ô, tiền đợt, thẻ Đặt hàng vs dự báo), Recharts 3.3.0 nạp lười chỉ ở Báo cáo, biểu đồ Doanh thu theo tuần giao cho kỳ Tháng, mặc định mở tab Đợt này; đã gồm sửa A2/A5/B1/B4 của issue #89 | `f55f3cf` |
| #88 | **Gói Báo cáo PR 4 (issue #83)**: `src/lib/opsReport.js` + 4 thẻ Đơn theo vùng / Giao hàng / Công nợ / Xử lý đơn web + ô giá dầu trong Cài đặt; đã gồm sửa A3/A4/A7/B2/B3/B5/B6 của issue #89 (km đường thật ×1,4, tiền dầu theo xe diesel 6,9 L/100 km × giá $/lít nhập tay, Đã thu chọn cách thanh toán + toast gộp `changePaidMany`) | `42d0c02` |
| #90 | **Link gửi cho khách luôn là wodovn.xyz** (Paul báo link cũ trong Cài đặt): lib mới `src/lib/siteLink.js` (`CUSTOMER_ORDER_LINK = https://www.wodovn.xyz/order`); `WebOrderingSettings.jsx` bỏ cách dựng link bằng `window.location.origin` (app nhân viên ở vercel.app nên cho ra link cũ) cho cả ô link, nút Copy và nút "Mở website"; sửa cùng lỗi ở `customerMessage.js` reminderMessage (blast radius — grep toàn repo chỉ có 2 chỗ này); test mới `test:sitelink` | `b507074` |
| #91 | **Thanh tab con Báo cáo dính khi cuộn** (Paul báo cuộn xuống là tab trôi mất): bọc thanh 3 tab con trong `sticky top-16 z-10 bg-page py-2` ở ReportPage — cùng mẫu cụm điều khiển dính của trang Đơn hàng (PR #74); chỉ sửa khung hiển thị, swipe đổi tab và logic tab giữ nguyên; test reporttabs thêm kiểm tra cấu trúc sticky | `eb3f2b3` |
| #92 | **Hết văng về màn hình chính khi mở trang tải lười sau cập nhật** (Paul báo bấm Báo cáo bị văng, bấm lại mới vào được — cơ chế: chunk cũ 404 → vite:preloadError → main.jsx reload → mất tab): `src/lib/resumeTab.js` nhớ tab đang xem trong sessionStorage, App khởi tạo activeTab từ đó + lưu mỗi lần chuyển tab; thêm `src/components/PageErrorBoundary.jsx` bọc khu vực trang (app trước đây không có khung đỡ lỗi nào); main.jsx chống vòng lặp tải lại 30 giây; test mới `test:resumetab` | `75330a4` |
| #94 | **Nhập hàng theo đơn vị mua + quy đổi** (Paul, 28/11: mua thùng/gói/chai nhưng app bắt nhập kg/g → giá vốn nấm mèo thành $17,24/g, mẻ Bánh cuốn bị tính ~$233/phần): nguyên liệu thêm `buyUnit`/`buySize` (đặt ở mục Kho), form Nhập hàng có chế độ "Theo {đơn vị mua}" (số lượng + giá 1 đơn vị, tổng tự suy hai chiều), lưu `qty` theo đơn vị dùng qua `buyToBase` (lib/inventory) + snapshot `buy` để hiện lịch sử; dữ liệu live đã sửa theo số Paul xác nhận (nấm mèo 1→1000 g, 3→3000 g; nước mắm tổng 7,8→23,4) — sau sửa mẻ trên = $45,65 ≈ $3,04/phần; test mới `test:buyunit` | `4a89ee3` |
| #95 | **Quy cách mua chi tiết như trên bao bì** (nâng cấp #94 theo ý Paul): form nguyên liệu khai `buyPacks × buyPackSize (buyPackMeasure)` — VD 1 thùng = 12 gói × 500 g — `buyBreakdown` trong lib/inventory tự nhân ra `buySize` (6 kg), `buyUnitOf` đọc qua nó; kiểu cũ chỉ-buySize vẫn chạy (dự phòng); form nhập hàng hiện quy cách đầy đủ + giá theo 100 g / 4 số lẻ cho đơn vị nhỏ; dữ liệu thật đã đặt quy cách cho 5 nguyên liệu (bột gạo, nấm mèo, bột ngọt, hạt nêm, nước mắm); test buyunit 23 kiểm | `4f9ec43` |
| #96 | **Lãi lỗ theo dòng tiền làm số chính** (Paul chốt mô hình dòng tiền 28/11 — nhập hàng tổng chi phí, bán thu vô trừ ra; công thức/mẻ chỉ tham khảo): thẻ đầu tab Kho → Lãi lỗ đổi thành "Lãi theo dòng tiền (bán thu vô − tiền ra)" dùng `cashNet` có sẵn của `profitReport` (lưới Doanh thu / Tiền mua hàng / Chi phí khác), thẻ giá vốn công thức xuống dưới ghi rõ tham khảo + khối cảnh báo đi theo nó; KHÔNG đổi logic tính; test mới `test:cashview` (9) | `868349e` |
| #98 | **Bỏ bắt buộc SĐT + ngày/giờ ở form Tạo đơn** (Paul, 29/11): `validate` nới — SĐT để trống OK (có nhập vẫn phải đủ 8 số), bỏ hẳn lỗi bắt buộc ngày/giờ cả đơn giao + đến lấy; `submit` chỉ tạo `deliverAt` khi có cả ngày và giờ, chưa chốt thì `null`; bỏ dấu * ở SĐT/Ngày/Giờ (Tên, Địa chỉ, món vẫn bắt buộc). App đã có sẵn xử lý đơn thiếu giờ: chip "Thiếu giờ giao", loại khỏi lộ trình/mẻ, in bill bỏ dòng giờ, `saleDate` lấy ngày tạo thay thế. PR #97 là bản gốc — đã đóng vì xung đột 1 file package.json với #96; #98 là bản thay thế nội dung y hệt dựng từ main mới (package.json gồm cả `test:cashview` + `test:orderform`); test mới `test:orderform` (14) | `223b44a` |
| #99 | **Trang Thực đơn website tự xếp món còn hàng lên trước** (Paul, 30/11): helper `availableFirst` (sort ổn định) trong `src/site/lib.js`, chỉ áp dụng ở `src/site/pages/Menu.jsx` cho cả nhóm danh mục + "Món khác" — món hết hàng xuống cuối nhóm, vẫn hiện mờ + nhãn hết hàng; thứ tự trong nhóm giữ nguyên như thực đơn app. Trang chủ/thanh toán/slug không đổi (khoá nguồn trong test). Test mới `test:menusort` (10) | `1804080` |
| #100 | **Phiếu làm hàng gom theo TUẦN + "Danh sách thêm"** (Paul, 30/11): `src/lib/prep.js` viết lại — `prepWeeks`/`prepSheet` theo tuần bán (Thứ 2–Chủ nhật chứa ngày Thứ 7, dùng `startOfWeek` của stats; ngày xếp đơn = `deliverAt ?? createdAt`), tổng chỉ tính đơn `pending`, đơn đến lấy giữa tuần gom chung, đơn pending sót tuần trước gộp vào tuần này, tab ngày → tab tuần; bỏ hẳn mục "Đơn theo giờ" ở `PrepPage` + bản in (`escposImage.drawPrepSheet` bỏ tham số giờ, `printQueue` theo đó). **Mốc in**: bấm In thành công → lưu tổng đã in của tuần vào `shop_settings.prepPrintMarks` (khoá `SHOP_KEYS` mới trong `useSettings`, cùng mẫu `weatherLog`); sau mốc, món nào tăng thì hiện thẻ **Danh sách thêm** (+N) trên phiếu và in kèm khi in lại; `prepDelta`/`withPrintMark` là hàm thuần. Test mới `test:prepweek` (33) | `1505626` |
| #103 | **Giá dầu tự động Servo Saver + đối chiếu phí ship + Bình dầu** (Paul duyệt kiến trúc A, 30/11; PR này THAY #101 — #101 đóng vì xung đột `useSettings.js` với #100, nội dung y hệt, file đó nay gồm cả hai khoá `prepPrintMarks` + `fuelPriceAuto`): cron hằng ngày của James ghi `shop_settings.data.fuelPriceAuto` {centsPerLitre, fuelType, station, priceUpdatedAt, fetchedAt} (điểm ghi an toàn = khoá `SHOP_KEYS` mới; app chỉ đọc, không nhúng API key). Trạm chuẩn cố định **OTR West Wodonga — chỉ có PDSL** (241,5¢/L ngày 28/11; đã seed giá trị đầu tiên sau merge). `opsReport`: `fuelPriceInfoOf` (auto > tay > mặc định; sửa giá tay/tắt công tắc thì giá tay ghi đè; legacy `fuelCostPerKm` vẫn honoured), `deliveryReport.runsDetail` theo từng đợt + `byZone.net`, `fuelTankOf` (800 km = 1 bình 55 L). Thẻ Giao hàng: dòng riêng **Tổng tiền ship đã thu**, dòng phí−dầu, bảng theo đợt, chênh theo vùng, mục **Bình dầu** (dồn từ đợt đầu trong hệ thống). Cài đặt: khối giá tự động + công tắc + ghi nguồn "Service Victoria — Fair Fuel Open Data" (bắt buộc theo điều khoản API). `test:opsreport` thêm 19 mục | `05dd226` |
| #104 | **Đổi loại đơn trong Sửa đơn + làm nổi "Giao hàng" ở Chờ xử lý** (Paul, 2/12): `NewOrderSheet` khi sửa đơn lấy loại theo chính đơn (trước đây theo tab đang mở — tìm kiếm mở đơn khác loại là form sai) và hiện nhóm nút **Loại đơn** khi đơn `pending`/`done` (chưa đi giao); lưu ghi `type: activeType` — đổi sang đến lấy: phí ship về 0 nhưng **giữ địa chỉ** trong đơn; đổi sang giao hàng: ô địa chỉ bắt buộc + phí tự tính theo vùng (feeAuto bật vì đơn đến lấy có phí 0). Tạo đơn không đổi. `OrdersPage`: cờ `highlightType={filter === 'pending'}` truyền vào `OrderRow` + `OrderCard` (3 chỗ render) — ở Chờ xử lý chữ **Giao hàng** cam đậm (orange-600); dòng loại đơn trên thẻ đổi "Giao" → "Giao hàng". Test mới `test:typeswitch` (15). LƯU Ý: `test:reporttabs` trượt 3 mục từ 1/12 trên cả main chưa sửa — fixture ghim tháng 11/2026, kỳ mặc định trượt theo lịch thật; cần ghim đồng hồ cho suite đó (việc riêng, chưa làm) | `42502df` |
| #105 | **Làm nổi "Giao hàng" ở mọi danh sách + icon xe tải ở dòng gọn** (Paul, 3/12 — xem danh sách Chờ nấu trên PC thấy chữ Giao hàng vẫn xám thường): bỏ hẳn cờ `highlightType` của #104 (trước chỉ bật ở Chờ xử lý) — chữ Giao hàng giờ cam đậm ở mọi danh sách, cả dòng gọn lẫn thẻ đơn; dòng gọn thêm icon `Truck` 14px trước chữ. `test:typeswitch` mở rộng 16 mục (khoá không còn cờ + có icon xe) | `1d577cb` |
| #106 | **Bánh cuốn + Bánh ướt chọn được 0,5 kg — app, website và cả hàm máy chủ** (Paul, 3/12): quy tắc chung mới `src/lib/qtyStep.js` (`qtyStepForName` theo `dishKey`: 'banh cuon'/'banh uot' → bước 0,5; món khác bước 1, kể cả Bánh Chưng/Tét). App: `NewOrderSheet` nút +/− theo bước món (`qtyStepOf`), ô số w-10, dòng giá thêm "/ 1 kg · đặt được 0,5 kg". Website: `QtyControl` + `Stepper` Checkout + nút gợi ý thêm món cùng bước 0,5; trang món hiện chú thích `t.halfKg` (Anh/Việt) — bản tĩnh chỉ hiện ở 2 trang banh-cuon/banh-uot. **SQL: `place_web_order` sửa qty int → numeric, nhận bước 0,5 (0,5–50, kiểm `trunc(qty * 2)`), chống trùng tính tiền theo numeric — ĐÃ CHẠY LÊN DB THẬT ngày 3/12 theo OK của Paul, TRƯỚC khi gộp (hàm mới tương thích ngược); đã kiểm prosrc: có numeric + trunc, hết ::int.** Test mới `test:halfstep` 36 mục | `1853b6a` |
| #108 | **Đơn sổ giấy: gắn nhãn "Sổ giấy" + khoá sửa (chỉ xem)** (Paul, 3/12 — 680 đơn lịch sử mùa trước nhập từ sổ giấy, mã `so-…`, nằm chung danh sách nên dễ nhầm với đơn đang bán; tối 3/12 Paul mở nhầm form sửa một đơn tháng 5/2026): quy tắc chung mới `src/lib/legacyOrder.js` (`isLegacyOrder`: id bắt đầu `so-`). Thẻ đơn + dòng gọn hiện nhãn **"Sổ giấy"** (BookOpen, hổ phách); nút mở đơn cũ ghi **"Xem đơn"**; `NewOrderSheet` mở đơn sổ giấy thì hiện **tóm tắt chỉ xem** (banner "chỉ xem, không sửa được… Cần sửa thì báo James", khách + món + tổng + ghi chú, không nút nộp). Đơn thường/web không đổi (test render đối chứng). Đơn sổ giấy đều đã giao xong nên không dính hàng chờ/phiếu làm hàng; Báo cáo vẫn đọc như cũ. Test mới `test:legacy` 24 mục | `630f271` |
| #109 | **Tìm kiếm ở Chờ xử lý / Chờ nấu không hiện đơn sổ giấy** (Paul, 4/12 — nối tiếp #108): `hiddenFromSearch(order, filterId)` trong `lib/legacyOrder.js` — đơn `so-…` bị loại khỏi kết quả tìm kiếm (cả tìm chữ lẫn lọc ngày) khi mục đang mở là `pending`/`cooking` (trang Chờ nấu riêng cũng vậy, filter khoá `cooking`); các mục đã xong (Hoàn thành / Đã ship / Đã thanh toán / Đã huỷ) tra vẫn ra như cũ; danh sách thường và số đếm tab không đổi. `test:legacy` mở rộng 31 mục | `27e8cf5` |
| #110 | **Chờ xử lý / Chờ nấu lọc theo TUẦN thay vì theo ngày** (Paul, 4/12; PR chồng trên #109, đã đổi base về main khi gộp): module mới `src/lib/dateFilter.js` — `matchesDate` (logic cũ chuyển nguyên vẹn từ OrdersPage, trả boolean chặt) + `matchesDateInWeek` (đơn khớp khi ngày tạo HOẶC ngày giao cùng tuần Thứ 2 → Chủ nhật với ngày được chọn, dùng `weekKeyOf` của lib/prep — cùng định nghĩa "đợt" với Phiếu làm hàng/Báo cáo). OrdersPage chọn hàm theo mục: pending/cooking → tuần, còn lại → ngày; nhãn kết quả ở hai trạm hiện "· tuần Thứ 7 DD/MM" (`weekLabel`). Test mới `test:weekfilter` 17 mục (ghim TZ Australia/Melbourne) | `67eb4ef` |
| #111 | **Sửa lỗi đổi loại đơn không lưu** (Paul phát hiện ở đơn #93, 4/12): PR #104 thêm nút đổi loại vào form Sửa đơn và form gửi `type: activeType`, nhưng `updateOrder` ở `src/hooks/useOrders.js` liệt kê tay các trường ghi xuống — **thiếu `type`** — nên từ 2/12 đổi loại xong bấm Lưu, đơn vẫn giữ loại cũ (phí/địa chỉ đổi theo nên nhìn như đã lưu; test của #104 chỉ khoá phía form). Sửa: hàm thuần mới `applyOrderEdit` ở `src/lib/orderEdit.js` ghi đủ trường kể cả type (thiếu type thì giữ loại cũ; giữ nguyên số đơn/trạng thái/thanh toán/geo), `updateOrder` dùng đúng hàm này. `test:typeswitch` 16 → 24 mục, kiểm hàm trực tiếp bằng dữ liệu đơn #93. Đơn #93 đã được James đổi thẳng trong dữ liệu sang Đến lấy theo lệnh Paul sau khi gộp | `a1ca2f2` |
| #112 | Đơn ship mặc định chế độ Theo giờ (ưu tiên giờ giao → tối ưu quãng đường; máy đã chọn Theo khu vực thì giữ) | Merge f6bb44b |
| #114 | **PR 1 của issue #113 (audit toàn app 06/12) — Tín hiệu dẫn đúng đơn**: A1+B1 bấm thông báo đơn web = ghi `receivedAt` + mở Đơn hàng → Chờ xử lý, cuộn tới và tô thẻ đơn (`focusOrderId`), bỏ tự tắt 10 phút, nhắc lại mỗi 12 phút trong giờ mở quán 05:00–21:30 (hằng số `REMIND_*` đầu `App.jsx`; R1 sau audit: `ordersRef` + deps `[ordersReady]`, hàm chung `isUnhandledWebOrder` ở `orderStatus.js`); A2+B2 Chờ xử lý gộp 2 loại đơn như Chờ nấu (pool + tìm kiếm), tab loại chỉ còn ở mục đã xong; A3 chip "Chưa nhắn khách" sống mọi trạng thái trừ huỷ (`needsCustomerMessage` bỏ điều kiện pending), nút Nhắn khách cho mọi đơn chưa huỷ, dòng "Chưa nhắn khách: N đơn" trên điện thoại; A10+C4 một khung xếp chồng chung (thông báo đơn trên, cảnh báo in dưới); D-a ô Tổng quan = `inboxAll`/`deliveryAction` (+ dòng phụ `inboxPickup`/`inboxDelivery`); D-b Sidebar mở đúng trạm của đơn gấp nhất. Test mới `test:signal` (41). Claude audit 2 vòng: ĐẠT (comment 7456037589) | `c8a0ac4` |
| #115 | **PR 2 của issue #113 — Tạo đơn và Chờ nấu**: A4+B4 form tạo đơn chọn loại ngay trong form (cả khi mở từ Chờ nấu), ngày mặc định thứ Bảy gần nhất, có ngày trống giờ → giờ mặc định + cờ `timeTbd` (qua cả `addOrder`/`applyOrderEdit`) + chip "Chưa hẹn giờ", kiểm trùng theo cùng khách + cùng tuần bán (`duplicates.js` dùng `weekKeyOf`), tự in bill đơn tay trên máy bật Tự in (F4: luôn chặn đơn > 1 ngày + đơn sổ giấy); A8 Chờ nấu mặc định tuần hiện tại, nhóm "Tuần sau (N)" gập, nhãn đợt kèm ngày (`batchDayLabel`, `splitCookingWeeks`); B5 nhóm "Chờ khách lấy (N)" + số `pickupReady` trên chip Hoàn thành và dòng phụ ô Tổng quan (OrdersPage tự tính `pickupReadyCount` — G1: OrdersPage KHÔNG nhận prop counts); B6 tìm kiếm thu gọn sau một nút trên điện thoại. F1: đơn timeTbd không bị báo trễ giả (`dueInfo`/`upcomingOrders` bỏ qua, lộ trình xếp vào nhóm chưa có giờ). Test mới `test:pr2` (36, gồm render thật OrdersPage). Claude audit 3 vòng: ĐẠT (F1–F4, G1 đã sửa) | `d3669a5` |
| #116 | **PR 3 của issue #113 — Thu tiền đúng chỗ**: A9+B3 nút "Đã thu" riêng (chọn cách trả, không đổi trạng thái giao) trên mỗi điểm dừng lộ trình + mục "Đã giao hôm nay (N)"; chip lọc "Chưa thu" ở Đơn hàng cho mọi vai trò (chỉ lọc, không hiện tổng cho nhân viên); D-c hàm dùng chung `unpaidOrders`/`unpaidSummary` (`lib/stats.js`, kỳ today/trip/week/older/all + kỳ `due` sau H1) cho Chốt ca, lộ trình, Màn hình chính, Công nợ; Công nợ tính từ ngày giao, chỉ đơn đã tới ngày giao (`due`: shipped/done/failed hoặc delivering quá ngày), `ageDays` ≥ 0, quá 7 ngày tô đỏ; D-e phiếu làm hàng gộp theo `dishKey`, chỉ đơn đã xác nhận, đơn chưa xác nhận hiện "+N chờ xác nhận". Test mới `test:pr3` (37). Claude audit 2 vòng: ĐẠT sau H1 (comment 7460415804) | `44a59ec` |
| #117 | **PR 4 của issue #113 — Lộ trình theo khung giờ**: A5 đơn web giao hàng ghi `deliverBy` (cuối khung giờ) ở Checkout + `place_web_order` (`sql/web_order_dedupe.sql` — file trong repo, James KHÔNG chạy trên DB live; tương thích ngược, Paul chạy trước hay sau deploy đều được; Claude đã kiểm SQL trên Postgres); `dueInfo`/`planRoute`/`planRouteByArea`/`computeBatches` dùng `deliverBy` cho đơn có khung giờ, đơn cũ không có `deliverBy` lùi về cửa sổ Cài đặt; B7 bỏ nút đổi Theo giờ/Theo khu vực hằng ngày — một chế độ khu vực + ràng buộc khung giờ, lựa chọn giữ trong Cài đặt; D-f `isLateOrder` đọc giờ chốt từ `webOrdering.deliveryCutoff`. Đo lại bảng 3.3 ở `test:routelinks`: tuần bận ≈62 km, 3/14 đơn có giờ trễ, 0/18 đơn web trễ. Claude audit: ĐẠT ngay vòng 1 (comment 7462332021). James tự gộp theo luật #113 của Paul | `607fd61` |
| #118 | **PR 5 của issue #113 — Đồng bộ an toàn**: A6 `useOrders.write` tách patch chạm status/thu tiền thành spec `orderStatus`/`orderPaid` (lib/sync `runSpec`) gọi RPC `set_order_status`/`set_order_paid` có canh giá trị hiện tại — conflict thì bỏ thao tác + thông báo "Đơn #N đã được máy khác đổi sang …" + tải lại; chưa có RPC thì tự lùi về `patch_data`. A7 dòng đỏ TopBar mở hộp "Thử lại" / "Bỏ thay đổi" (hỏi lại trước khi bỏ); ghi cài đặt 0 dòng = lỗi; `prepPrintMarks` qua RPC `patch_shop_setting` (security definer, khoá này cho mọi thành viên, khoá khác chỉ chủ quán). D-h `useSettings.write` vá từng khoá đổi (hết đè cả khối / đè `fuelPriceAuto`). D-i `editOrder` dùng `saveCustomerQuiet` (không đụng `lastOrderAt`); khách đã có vá từng trường qua `patch_data`. SQL `sql/sync_safety.sql` (chỉ thêm hàm, tương thích ngược — **Paul chạy trước/sau deploy đều được; chưa chạy thì A6 chưa có tác dụng và nhân viên in phiếu thấy dòng đỏ**). P1 sau audit: `set_order_paid` coalesce `paid` null → false. `test:sync` mở rộng (s8 = S8, s8b, s9/s9b = S9, s10 fallback). Claude audit: ĐẠT kèm P1 (comment 7465567355), James sửa + tự gộp theo chỉ định của Claude. **Mang sang PR 6 (nit của Claude): OrdersPage.jsx gọi `dueInfo` thiếu `webOrdering`; opsReport.js gọi `planRouteByArea` thiếu `webOrdering`** | `bb8e68f` |

| #119 | **PR 6 của issue #113 — Bố cục + dữ liệu còn lại (PR cuối của loạt)**: C1 OrdersPage split view — cột chi tiết thành khung cuộn riêng, đầu thẻ + hàng nút chính dính trong thẻ chỉ qua prop `stickyChrome` (sticky đặt trên wrapper của khối Chờ xử lý / Giao không được); nút nổi "Tạo đơn" ở `lg` dời sang cột danh sách (`lg:left-[20rem]`) khỏi đè nút "Hoàn thành"; C2 Sidebar cuộn cả khối, mục menu `py-2.5`, 2 banner nối 1 khối; C3 RoutePlanner link Gọi/Chỉ đường/Maps/địa chỉ `min-h-11`, nút "Đã giao xong" cả hàng; C5 website 390px (MessengerButton trên thanh Xem đơn ở checkout, ẩn nút Đặt món khi đang ở trang Đặt món); C6 chú thích donut bỏ truncate; D-d helper dùng chung `lib/sellingWeek.js` — Chủ nhật hiện cả 2 đợt kèm nhãn ngày ở cả 3 màn; D-g `lib/phoneKey.js` dùng chung (+61/61/0061 → đầu 0) cho `duplicates` + `useCustomers`, SQL chỉ-đọc `sql/phone_key.sql` liệt kê khách trùng chờ Paul duyệt (KHÔNG tự gộp khách); D-j ghi rõ quy ước doanh thu tuần ở `summarize` + `sql/match_zone.sql` viết lại bỏ dấu bằng `translate()` như JS; D-k sửa các ghi chú handover đã cũ (summarize theo saleDate từ #84, lọc deliverAt bỏ ở #59, chế độ lộ trình nay ở Cài đặt); E4 `test:reporttabs` ghim đồng hồ (Thứ Bảy 21/11/2026) — PASS toàn bộ; kèm 2 nit PR 4 (OrdersPage truyền `webOrdering` vào `dueInfo`/OrderCard; opsReport truyền vào `planRouteByArea`). P1 sau audit: `mergeInto` viết lại — không dựng Map trên danh bạ cũ, giữ mọi bản ghi, chỉ cập nhật bản đầu tiên trùng khoá (không còn xoá khách trùng oan). Test mới `test:pr6` (50). Claude audit 4 vòng: ĐẠT (comment 7468204201). James tự gộp theo luật #113 của Paul; kiểm sau gộp: build PASS, 30/30 suite PASS, bundle live khớp (staff `main-C5lNymay.js`, order `order-BbPeBsbP.js`). **Còn chờ Paul: chạy 4 file SQL (sync_safety, web_order_dedupe, phone_key, match_zone) + duyệt danh sách khách trùng (D-g) và tên món (C7 — chưa đổi tên nào)** | `fa382b1` |
| #120 | **C7 của issue #113 — thống nhất tên mục điều hướng** (Paul chốt tên 7/12): navigation.js home "Màn hình chính" → "Tổng quan", menu "Quản lý món ăn" → "Món ăn" (cả hai khớp BottomNav), activity "Customer Active" → "Khách trên web", inventory "Inventory Management" → "Quản lý kho"; NewOrderSheet sửa câu hướng dẫn theo tên mới. test:pr6 thêm 3 khoá C7 (53/53) | `42787b2` |
| #122 | **Chốt ca chia 2 khối** (issue #121, Claude làm theo Paul 08/12): `dailyCollection` thêm `current` / `debt` theo `saleDate` so với `startOfWeek`; thẻ Chốt ca 1 vòng tròn tổng ngày, lát thu nợ tô nhạt, chú thích 2 khối "Tiền bán tuần này" / "Thu nợ tuần trước" (khối 0 đơn ẩn); tin "Gửi chốt ca" chia khối. Test `test:shiftclose` | `82a7c21` |
| #124 | **Thẻ "Tiền đã thu 4 tuần gần nhất"** (Claude làm theo Paul 08/12): `weeklyCollection(orders, 4, now)` gom tiền đã thu theo tuần thứ Hai→CN theo `paidAt` (cùng cách Chốt ca, cộng các ngày Chốt ca = số tuần); thẻ dưới Chốt ca (chủ + quản lý): ô cộng 4 tuần Tiền mặt / PayID / Chuyển khoản / Tổng, rồi từng tuần có thanh màu. Test `test:weekly` | `3b09aa2` |
| #125 | Chuyển thẻ "Tiền đã thu 4 tuần gần nhất" sang **Báo cáo › Theo kỳ** (Paul 08/12): `components/WeeklyCollectionCard.jsx`, đặt trước Giao hàng / Công nợ, luôn 4 tuần tới hôm nay (không theo kỳ chọn); bỏ khỏi Màn hình chính nên quản lý không còn thấy | `81bcb07` |
| #126 | Quản lý xem thẻ "Tiền đã thu 4 tuần gần nhất" ở Màn hình chính dưới Chốt ca (`isManager && !isOwner`), vì Báo cáo chỉ chủ quán mở; chủ quán xem ở Báo cáo › Theo kỳ | `fd08ef2` |
| #127 | **Ảnh Lạp Xưởng mới trên website** (Paul chọn bản Gemini 11/12): thay `public/site/photos/lap-xuong.webp` 520×520 → 1024×1024 (cắt vuông từ ảnh Gemini Paul gửi; đĩa lạp xưởng của quán trên bàn gỗ mộc, tỏi + tiêu) và `public/site/thumbs/lap-xuong.webp` 96×96 cùng nguồn. File nhị phân tải qua GitHub web (commits 69cbd83, 5d7662e trên nhánh feat-lap-xuong-photo) vì push-files không nhận file nhị phân. Không đổi code. Kiểm sau gộp: blob trên main khớp file nguồn; ảnh live trên wodovn.xyz khớp md5 | `c40e91e` |
| #128 | **Mô tả mới cho món Lạp Xưởng** (Paul gửi 11/12): thay `description` VI trong `src/site/data/dishes.js` bằng nguyên văn của Paul (gọn dấu chấm cuối câu), bản EN dịch sát nghĩa để khớp hai ngôn ngữ (bỏ ý "phơi 24 giờ / đã chín" vì bản mới của Paul không còn). Câu ngắn trên thẻ món giữ nguyên. Kiểm sau gộp: build PASS, test:menusort 16/16, mô tả mới có trên trang live wodovn.xyz/order/menu/lap-xuong | `6d07c0c` |
| #129 | **Fix ghim vị trí: đọc toạ độ dán sẵn kiểu Apple Maps** (gốc rễ đợt 12/12/2026 — địa chỉ copy từ Apple Maps có dòng toạ độ kiểu "36.12636° S, 146.88284° E" bị gửi nguyên cho Nominatim nên đơn #133/#134/#142 mất toạ độ): `src/lib/geo.js` thêm `coordsFromAddress` (đọc cặp toạ độ có dấu °/chữ bán cầu hoặc cặp số âm, chống nhận nhầm + kiểm tra phạm vi ±90/±180), `stripCoordsFromAddress` (bỏ dòng toạ độ khỏi câu tra Nominatim) và `zoneFromAddressText` (suburb + postcode từ dòng địa chỉ); `geocode()` dùng thẳng toạ độ dán sẵn kèm zone, lưu cache, không gọi mạng. Test `test:ordergeo` thêm 12 ca (PR báo 25/25 + build PASS + 32/32 suite trên nhánh trước gộp). Paul dặn để draft, gộp sáng CN 13/12/2026 theo lịch hẹn một lần. Kiểm sau gộp: Paul đã cho phép chạy lại trưa 13/12 — build PASS, test:ordergeo 25/25, 32/32 suite PASS, bundle live khớp bản build | `af439e7` |
| #131 | **Ảnh mới bản vintage cho 3 món trên website** (Paul chốt qua phòng Ads 15/12/2026): Bánh Ướt có ảnh lần đầu (tấm mâm nhìn từ trên — thay khung "Ảnh sắp có", bật `photo` trong `dishes.js`), Bánh Cuốn + Chả Bì thay ảnh vintage mới; cả 3 cắt khung vuông 1024×1024 WebP + thumb 96×96 cho app nhân viên; 6 file ảnh đối chiếu md5 khớp byte trước và sau gộp (bản live wodovn.xyz khớp bản build). Build PASS + 32/32 suite sau gộp. Giò Thủ/Chả Bò không thuộc đợt này | `f80f710` |
| #132 | **Ảnh gốc cho Chả Bò + Tàu Hũ Singapore** (Paul gửi ảnh gốc qua phòng Ads 15/12/2026, dặn dùng nguyên gốc, không ghép nền vintage): Chả Bò thay file ảnh + thumb (code đã trỏ sẵn); Tàu Hũ Singapore có ảnh lần đầu (món đã có sẵn trên web, bật `photo` trong `dishes.js`). Cắt khung vuông 1024×1024 WebP + thumb 96×96; đối chiếu md5 khớp byte trước/sau gộp, bản live wodovn.xyz khớp bản build. Build PASS + 32/32 suite sau gộp | `5411890` |
| #133 | **Sửa bộ nhớ đệm ảnh món trong app** (Paul báo 15/12: thay ảnh Lạp Xưởng từ PR #127 mà app vẫn hiện ảnh cũ): service worker cấu hình `/site/thumbs/` bằng CacheFirst 90 ngày nên máy đã lưu ảnh cũ không tải lại khi trùng tên file. Đổi sang `StaleWhileRevalidate` + đổi tên cache `thumbs` → `thumbs-v2` (bỏ ngay kho stale); thêm suite `test:swcache` khoá cấu hình. Build PASS + 33/33 suite sau gộp; sw.js live đã có cấu hình mới — các máy mở app 1–2 lần là ảnh món mới hiện đủ | `af5dd8e` |
| #130 | **Bot Messenger + khung giờ ship 15 phút** (James làm, Claude gộp 17/12/2026, commit `3de13ed`): mỗi khung 15 phút nhận 1 đơn giao hàng (`delivery_slots`, `slot_taken`, `deliverBy` = cuối khung); bot Messenger chốt đơn (`api/messenger.js`, `src/bot/*`). Vercel Ready. **Paul đã chạy `sql/web_order_dedupe.sql` trên Supabase của quán 17/12, 3 ô true.** `sql/messenger_bot.sql` CHƯA chạy (chờ khoá Meta, xem `docs/messenger-bot.md`) | `3de13ed` |
| #135 | **iOS: thanh menu dưới kẹt giữa màn hình** sau khi bàn phím đóng (Paul 20/12, ảnh trang Báo cáo): `hooks/useKeyboardViewportFix.js` gắn trong `Shop` — ô nhập mất focus hoặc visualViewport cao trở lại thì `scrollTo(y+1)`→`scrollTo(y)` để iOS tính lại khung. Test `test:keyboardfix`. Chưa thử trên iPhone thật | `959beee` |
| #136 | **Giao diện tối trên điện thoại chạm nhạy như sáng** (Paul 20/12): chỉ máy cảm ứng — bỏ quầng sáng `.staff-press::after`, ẩn viền gradient tab (viền cam 1px), bóng thẻ 2 lớp. Lý do: iPhone vẽ bóng mờ trên luồng chính nên chạm trễ. Máy tính giữ nguyên hiệu ứng | `a56693d` |
| #137 | **Ô "Tổng 4 tuần" trắng trên trắng ở giao diện tối** (Paul 20/12): `WeeklyCollectionCard` đổi nền `bg-slate-900` (giao diện tối đảo thành gần trắng) sang `bg-orange-500 text-white`, đúng ở cả hai giao diện | `3298797` |
| #138 | **Lõi xếp đơn ship: "kịp giờ trước, ít km sau" cho MỌI đơn** (Paul 21/12). `src/lib/route.js` `planRouteByArea` viết lại: chi phí = phút lái + phạt trễ (`GRACE_MIN` 10 phút, phạt lồi), 3 thứ tự khởi đầu + or-opt + 2-opt, tất định; **bỏ `CROSS_HOUR` và luật "đơn bên kia sông hẹn trước 10:00 là đơn gấp"** (mục 24/11 bên dưới đã cũ). Đơn chưa hẹn giờ được chèn chỗ tiện đường. Mỗi điểm dừng trả thêm `eta`, `lateMin`, `earlyMin`; plan trả `lateCount`. `src/lib/routeStart.js` (mới): mốc xuất phát lưu trên máy (`restaurant-app.routeStart`, hết hạn 90 phút) — GPS, điểm vừa bấm "Đã giao xong"/"Giao không được", hoặc quán khi bấm "Đã mang đi"; không còn mất khi đổi tab. `RoutePlanner` hiện giờ dự kiến tới, cảnh báo trễ, nhắc gọi khách khi tới sớm hơn 1 tiếng. `opsReport.runPlan`: đợt cũ xếp từ giờ xuất phát danh nghĩa + nhớ kết quả → **km/tiền dầu ước tính trong Báo cáo đổi so với trước**. `planRoute` (chế độ theo giờ, `batches.js`) không đụng. Test `test:routeplan` 47/47; backtest chạy lại được `npm run backtest:route` (bản cũ đóng băng ở `tests/route-plan/legacy-route.mjs`, đừng sửa): 49,6 km/chuyến so với 57,3; đơn trễ >10 phút 1,4% so với 7,8% — dữ liệu MÔ PHỎNG. Chưa thử GPS trên iPhone thật | `c5188fd` |
| #139 | **Sửa lỗi từ đợt soát UI toàn app** (Paul 21/12): luật CSS chung trong `staff-motion.css` cho `text-white` trên nền `bg-slate-900` ở giao diện tối (ô chú thích biểu đồ, nút đang chọn "Nhịp tuần", nút "Đóng" đơn sổ giấy); thanh menu dưới ≤430px chữ 12px + ô rộng theo nhãn; giờ giao ở "Nấu xong, chờ mang đi" không bị cắt; tên vùng phí ở Báo cáo › Giao hàng không bị cắt; "Xoá vùng" và "Bỏ logo" có hỏi lại; nút loại đơn không chọn dùng `bg-card`. Còn để Paul quyết: vùng chạm <44px (link SĐT/địa chỉ trên thẻ đơn), tương phản nút cam chữ trắng, nút nổi "Tạo đơn" che nút thẻ đơn | `b2efe15` |
| #140 | **Đơn ship: bấm đơn nào chỉ mở riêng địa chỉ đơn đó; cả lộ trình một nút** (Paul 22/12 — bấm địa chỉ nào cũng "dính lộ trình"): `RoutePlanner` bỏ `legOrigin` (chỉ đường từng chặng điểm trước → điểm này). Mỗi đơn một nút "Chỉ đường tới đây" = `directionsUrl(null, [g], mapsApp)` (chỉ có đích, app bản đồ lấy vị trí hiện tại); bỏ link Google Maps phụ. Cả lộ trình một nút theo `settings.mapsApp` (chuyến >10 điểm vẫn chia đoạn). `test:routeplan` 52/52. Chưa thử trên Apple Maps thật | `cd03144` |
| #141 | **Website: nút "Đặt món" ở thanh đầu không còn bị cắt mép** trên điện thoại hẹp hơn 424px (`src/site/ui.jsx`): chỉ thu khoảng cách thanh menu và lề nút; từ 424px trở lên giữ nguyên. Paul chốt website chỉ sửa đúng chỗ này. | `4cf7475` |
| #123 | **Thực đơn website: một danh sách duy nhất, xếp theo bán chạy** (Paul yêu cầu 08/12): Menu.jsx bỏ chia nhóm CATEGORIES (bỏ thanh chọn nhóm + tiêu đề từng mục); thứ tự do `menuDisplayOrder` + `MENU_DISPLAY_ORDER` trong site/lib.js — còn hàng lên trước, trong mỗi nhóm còn/hết theo tổng số lượng đã bán thật (gồm sổ giấy, chốt 08/12: Bánh cuốn 445,5 → Giò Lụa 371,5 → Chả Bì 218 → Bánh Giò 212 → Mọc Giò Sống 192 → Giò Thủ 100 → Bò Viên 99 → Chả Chiên 83 → Lạp Xưởng 72,5; Tàu Hũ 200 đứng đầu nhóm đang tắt bán); **Bánh Ướt (65,5) ghim ngay sau Bánh cuốn** + thêm nội dung riêng trong dishes.js (id khớp thực đơn app, photo: null — chưa có ảnh thật) nên có trang /order/menu/banh-uot. Chỉ trang Thực đơn đổi; seo.js hasMenuSection giữ nguyên. test:menusort 16/16; build PASS 29 trang; 31/31 suite PASS; bundle live khớp (order `order-BijHIv-X.js`, staff `main-DjNxcIBO.js`) | `9b97860` |
| #134 | **Danh bạ: lưu khách cả khi không có SĐT** (Paul duyệt gộp sau giờ chốt đơn 18/12/2026): luật cũ trong `src/App.jsx` chỉ lưu khách có SĐT nên khách không SĐT không hiện khi gõ tên tạo đơn; 37 khách thiếu đã bổ sung dữ liệu riêng. Bỏ điều kiện SĐT khi tạo/sửa đơn, khách không SĐT nhận diện theo tên đã chuẩn hoá. test:pr6 58/58; build PASS + 34/34 suite PASS sau gộp | `a05ec58` |

## 2. PR đã đóng KHÔNG merge

- **PR #42** (đường số đơn + đường doanh thu trên biểu đồ Home): đóng ngày 2026-11-20 kèm comment giải thích —
  Paul quyết định bỏ hẳn biểu đồ Home (việc xoá gộp vào PR #43) nên toàn bộ PR này hết ý nghĩa. Đừng mở lại.
- **PR #49** (donut Tiền tuần này): đóng ngày 2026-11-21 KHÔNG merge vì xung đột add/add với main
  ở `src/lib/donut.js` + `tests/donut/run.mjs` sau khi PR #48 merge (cả hai PR cùng tạo mới hai file này).
  Nội dung đã hoà, kiểm chứng (build + test:donut 23/23 + mọi suite) và merge qua **PR #50**. Đừng mở lại PR #49.

## 3. Quyết định thiết kế hiện hành (đừng làm ngược lại)

- **Khung giờ giao là HẠN CHÓT, giao sớm hơn giờ hẹn là được** (Paul chốt 22/12/2026, sau PR #138): `planRouteByArea` chỉ phạt trễ (quá `deadlineOf` + 10 phút), KHÔNG phạt tới sớm và không cho xe chờ tới đầu khung. Đừng thêm phạt tới sớm / thời gian chờ vào lõi xếp lộ trình. Dòng "sớm hơn giờ hẹn … — nên gọi trước" trên màn Đơn ship (tới sớm hơn 1 tiếng) chỉ là lời nhắc, không đổi thứ tự.

- **Chốt ca = tiền thật thu hôm nay (theo `paidAt`), CHIA theo tuần bán của đơn** (issue #121, Paul chốt 08/12): tổng ngày giữ nguyên để khớp két; phần tiền của đơn bán trước tuần này hiện riêng ở khối "Thu nợ tuần trước". **Không** tách 2 biểu đồ, **không** bỏ tiền nợ khỏi tổng Chốt ca. Tổng tuần / Báo cáo / Công nợ vẫn theo `saleDate`.

- **Màn hình chính không còn biểu đồ lợi nhuận.** Số liệu tuần xem ở mục Báo cáo (thẻ Hiệu suất Tuần).
  Thiết lập `profitTarget` trong settings **không còn được dùng để vẽ** (giá trị lưu trên máy vẫn còn, vô hại).
- **Mục tiêu lãi tuần = TỰ ĐỘNG theo dữ liệu** (`src/lib/autoTarget.js`), Paul chốt công thức:
  mục tiêu của một tuần chỉ tính từ các tuần **đã kết thúc trước nó** (walk-forward):
  baseline = trung bình lãi ròng (trường `profit` của `profitReport`) của tối đa 4 tuần gần nhất;
  hệ số = lãi tuần gần nhất / baseline, kẹp trong **[0,8 – 1,2]**; mục tiêu = baseline × hệ số, làm tròn **$10**;
  không có lịch sử hoặc baseline ≤ 0 → không có mục tiêu.
  Ví dụ chuẩn: quanh $500 → mục tiêu $500; tuần gần nhất $600 → $600; $400 → $400.
- **Lãi theo món chỉ có MỘT chỗ: trang Inventory → tab "Lãi lỗ" → thẻ "Lãi theo món"**
  (dữ liệu `profitReport().dishes`, có bộ chọn kỳ riêng + thẻ Menu Engineering).
  Đừng thêm lại bản sao ở Báo cáo — PR #44 từng thêm và PR #45 đã gỡ vì trùng.
  Biên lãi % theo món hiển thị trong cùng thẻ đó (món chưa có công thức thì ẩn % để tránh con số 100% gây hiểu lầm).
- **Lãi theo kênh trong thẻ Hiệu suất là LÃI GỘP** (doanh thu kênh − giá vốn kênh).
  Chi phí chung của tuần (điện, bao bì…) không tách theo kênh được — lãi ròng tuần nằm trong tooltip của thẻ.
  Ngưỡng "đơn cao giá" = tổng đơn ≥ **$50**, hằng số `HIGH_VALUE_ORDER_MIN` ở đầu `profitReport` (`src/lib/inventory.js`).
- **Nhịp tuần trong tháng** (`WeekRhythmCard`): dùng đúng hàm `weekOfMonth` của `src/lib/forecast*`,
  chỉ tính tuần đã kết thúc, tối đa 6 tháng, cần ≥ 12 tuần dữ liệu mới kết luận (ít hơn thì hiện "chưa đủ dữ liệu").
- **Khách mới/quay lại** (`CustomerStatsCard`): định danh bằng `customerKey` của app
  (SĐT chỉ lấy chữ số; không có SĐT thì tên chuẩn hoá). Đơn huỷ không tạo lịch sử khách;
  đơn thiếu cả tên lẫn SĐT bị loại khỏi thống kê và được đếm công khai ở cuối thẻ.
- **Tab Customer Active — thẻ "Hoạt Động Khách Hàng Website"** (PR #46): đọc khoá `insights`
  của RPC `customer_activity()` (30 ngày + xu hướng 8 tuần; các khoá cũ `live`/`periods`/`abandoned`
  giữ nguyên; thẻ tự ẩn nếu phản hồi thiếu `insights`).
  **"Tương tác sâu" = thời lượng phiên ≥ 60 giây HOẶC `max_stage ≥ 1`.**
  Phễu 4 bước thật: Vào website → Có món trong giỏ → Vào trang đặt → Đã đặt xong (từ `periods.days30`) —
  KHÔNG có bước "xem chi tiết sản phẩm" vì web là menu một trang, không đo được.
  Nguồn truy cập phân loại ở `src/site/trackClassify.js`: google/facebook/instagram/zalo/direct/other
  (UTM ưu tiên hơn referrer, first-touch theo phiên). Khách quay lại tính theo `vid` bền
  (localStorage `site.vid`). Vị trí khách chỉ ở mức múi giờ — web không lấy được vị trí chính xác.
  Khối thống kê tỉ lệ theo kỳ cũ ở giữa trang đã gỡ; thẻ đang-online trực tiếp và danh sách khách bỏ dở giữ nguyên.
- **Bề rộng trang + tooltip biểu đồ** (PR #47): wrapper gốc của ReportPage/CustomerActivityPage/InventoryPage
  có class riêng (`report-page`/`activity-page`/`inventory-page`) và quy tắc ở cuối `src/index.css`:
  `@media ≥1024px` thì `max-width: none` (trải hết vùng main); dưới 1024px giữ max-width cũ.
  Các trang còn lại giữ nguyên bề rộng (Home/Đơn hàng/Chuẩn bị đã tự nới theo bậc; Khách hàng/Món ăn là danh sách 1 cột; Cài đặt là form).
  Tooltip biểu đồ dùng component chung **`src/components/ChartTip.jsx`**: mỗi tầng biểu đồ một hộp riêng,
  hiện khi rê chuột/chạm ô tuần, ẩn khi rê ra hoặc chạm chỗ khác (thuộc tính `data-chart-tip-zone`),
  bề rộng cố định và kẹp trong vùng vẽ bằng `clamp()`. **Đừng dùng lại tooltip native `title`** cho chấm biểu đồ —
  nó không hiện khi chạm trên mobile và tự ẩn sau vài giây (đây là lỗi Paul bắt gặp).
- **Hai donut ở Home — hai mẫu KHÁC nhau theo ý Paul** (đừng đồng bộ style):
  thẻ **Chốt ca hôm nay** (đứng trên cùng Home, chỉ quản lý/chủ thấy) là vòng liền mạch —
  lát theo cách trả (tiền mặt emerald / chuyển khoản xanh dương / PayID tím / chưa ghi cách trả xám) + Còn phải thu đỏ nhạt,
  mẫu số = đã thu + còn phải thu hôm nay, tâm = đã thu hôm nay.
  Thẻ **Tiền tuần này** là lát **bo tròn hai đầu + khe hở** — tâm = tổng tiền tuần + số đơn;
  vòng chỉ 2 lát: Đã thanh toán `#3b82f6` / Chưa thanh toán `#f87171`.
  Cả hai dùng chung `src/lib/donut.js` (`donutSegments(values, circumference, {gap, strokeWidth})` —
  không truyền options thì ra các trường cũ cho Chốt ca; có gap thì thêm `drawLength`/`drawOffset`).
  Định nghĩa tiền tuần lấy từ `summarize()` (`src/lib/stats.js`): đơn chưa huỷ, thuộc tuần theo
  **ngày bán `saleDate` (`deliverAt ?? createdAt`)** — KHÔNG còn theo `createdAt` như ghi cũ (đã đổi từ PR #84);
  đã thanh toán = đơn có `paid = true` (`weekPaid`), chưa thanh toán = `weekRevenue − weekPaid` (`weekUnpaid`).
  Quy ước doanh thu tuần (gồm đơn web chưa xác nhận + đơn giao không được, chỉ trừ đơn huỷ) đã ghi rõ
  ở đầu `summarize` (D-j, PR 6 của issue #113).
- **Quy trình giao hàng** (Paul chốt 21/11; GĐ1 = PR #52, tài liệu đầy đủ `quy-trinh-giao-hang-de-xuat-2026-11-21.md`
  ở workspace của James): đơn giao có trạng thái **`delivering` "Đang giao"** giữa `done` và `shipped`
  (nút "Đã mang đi" → `delivering`, "Đã giao xong" → `shipped`); đơn đến lấy KHÔNG có bước này.
  `PREVIOUS_STATUS` giữ `shipped: 'done'` cho đơn đến lấy; OrdersPage tự phân biệt theo loại đơn
  (đơn giao: shipped quay về `delivering`). `RoutePlanner` chạy trên **mọi** đơn `delivering`
  (bộ lọc "deliverAt hôm nay hoặc sớm hơn" đã bị **PR #59 bỏ hẳn** — ghi chú cũ ở đây đã stale, D-k/PR 6);
  thiếu `deliverAt` hiện ở nhóm cuối "Chưa có giờ giao" — không bao giờ giấu đơn đang trên xe. Nút chỉ đường của mỗi đơn
  chỉ mở **riêng địa chỉ đơn đó** (không nối điểm trước), cả lộ trình **một nút**, cùng theo ứng dụng bản đồ ở Cài đặt
  (Paul đổi 22/12, PR #140 — bản "chỉ đường từng chặng, Apple mặc định / Google phụ" của PR #52 đã bỏ); nút "Gửi lộ trình cho shipper" giữ nguyên.
  Hàng chờ nấu gộp chung đơn giao + đến lấy (bộ lọc "Chờ nấu": `pending` + đã xác nhận — web có
  `confirmedAt`, đơn tại quán mặc định xác nhận; riêng view này gộp cả hai loại đơn).
  **Hai trạm TÁCH HẲN nhau** (Paul chốt bổ sung 21/11, PR #54): "Chờ xử lý" chỉ còn đơn CHƯA xác nhận
  (`isInboxOrder = pending && !isCookingOrder` trong `batches.js`); xác nhận xong đơn rời hẳn Chờ xử lý
  và nằm chờ ở **mục Chờ nấu riêng** (trang `CookingPage`, có mục trong điều hướng + badge `cookingCount`)
  cho tới khi nấu xong — đừng để hai trạm chồng nhau trở lại. Gom đợt và
  đơn trễ nằm ở `src/lib/batches.js` (GĐ2 = PR #53): đợt tối đa **15 đơn theo ngày giao**, thứ tự
  `planRoute`; **đơn trễ** = đơn giao tạo SAU 22:00 ngày trước ngày giao (`LATE_CUTOFF_HOUR = 22`),
  hiện riêng trên cùng hàng chờ nấu và không vào đợt. Thu tiền giữ cờ `paid` riêng — đừng gắn
  câu hỏi thu tiền vào nút "Đã giao xong". Tiến độ chuyến ở `RoutePlanner` trên main hiện tính từ đơn
  `shipped` có `deliverAt` hôm nay hoặc sớm hơn — mô phỏng 100 đơn (21/11) cho thấy công thức này bị
  đơn lịch sử làm sai nặng (lúc xuất phát đã hiện "Đã giao 12/28"). **Đã sửa ở PR #55 (đã merge)**: `setStatus`
  trong `useOrders.js` đóng dấu `shippedAt` khi đơn vào `shipped` (xoá khi quay lui, cùng mẫu
  `paidAt`), tiến độ/đối soát chỉ đếm đơn giao có `shippedAt` hôm nay (helper `isShippedToday` trong
  `orderStatus.js`); đơn ship trước khi bản sửa này gộp thì không có `shippedAt` nên không được tính
  (chủ ý — là lịch sử). PR #55 (đã merge) cũng sửa link lộ trình: helper `routeSegments` (`geo.js`) chia link
  thành đoạn tối đa 10 điểm nối tiếp nhau (điểm cuối đoạn trước = điểm đầu đoạn sau) cho cả nút mở
  lộ trình lẫn tin nhắn shipper — đừng quay lại link đơn cho chuyến dài, `MAX_ROUTE_STOPS = 10` sẽ
  âm thầm cắt điểm cuối.

## 4. PR nháp đang mở — chờ Paul, ĐỪNG merge

- **PR #36** (`glass-dashboard-demo`): demo giao diện kính tối trên dashboard thật. Paul chưa chốt dùng hay không.
- **PR #41** (`light-glass-demo`): demo kính sáng trắng–xanh trên app thật (đang ở v3, đã bỏ backdrop-filter ở thẻ cho nhẹ máy). Paul chưa chốt.
- (PR #54, #55, #56, #57, #58, #59 đã merge ngày 21/11 — xem mục 1.)



## 5. Việc còn mở / cảnh báo đã biết (chưa ai làm)

- ⚠️ **`matchZone` (JS) và `match_zone` (SQL) đã lệch nhau** về dấu tiếng Việt (JS bỏ dấu, SQL chỉ hạ chữ thường)
  → phí ship đơn web có thể khác giữa client và server. **PR 6 (issue #113) đã soạn `sql/match_zone.sql`**
  (SQL bỏ dấu như JS) — còn chờ Paul chạy file trên Supabase thì mới hết lệch trên DB live.
- **Dự báo (forecast)**: hệ số Tết học từ đúng 1 tuần Tết lịch sử và có thể bị tính trùng với nhóm ngày lễ;
  độ chính xác hiển thị có thể dựa trên chỉ 1 tuần backtest (lạc quan giả); `forecastLog` lưu 104 tuần nhưng
  chưa có code so với thực tế; danh sách chuẩn bị món chưa dùng kết quả dự báo.
- `esbuild` được `build:bridge` dùng nhưng chưa khai báo trong `package.json`.
- Bài toán hiệu năng dài hạn: khi dữ liệu tiệm tới ~40–50k đơn, nên cân nhắc chỉ tải 6–12 tháng gần nhất
  + bảng tổng hợp tháng (backtest 50k: app chậm rõ ở Home; 100k: Home gãy).
- Chuông đơn web **chưa khử trùng giữa các máy**: 1 đơn web kêu trên mọi máy mỗi 3,5 giây tới khi có người bấm Nhận
  (chưa chốt có chỉ định 1 máy kêu hay không).
- **Lộ trình giao** (audit của James 21/11, báo cáo `restaurant-app-route-audit-2026-11-21.md`): tab Đơn ship
  và mục Giao hàng của tab Đơn hàng là **cùng một `OrdersPage` + `RoutePlanner`** (Đơn ship = `fixedType="delivery"`)
  — đừng xây tính năng lộ trình ở hai nơi. Lỗ hổng đã biết: lộ trình **không lọc theo ngày** (đơn tuần trước lẫn vào
  khung "Đã trễ giờ"); đơn thiếu địa chỉ/giờ giao **bị loại âm thầm** khỏi lộ trình; link Maps tối đa 10 điểm
  (`MAX_ROUTE_STOPS`); đơn `pending` (bếp chưa xong) vẫn bấm "Đã ship" được. **Cập nhật 21/11: Paul đã
  chốt quy trình của anh + góp ý của James** (xác nhận & nhắn khách → hàng chờ nấu CHUNG đơn giao +
  đến lấy, code tự sắp đợt theo giờ giao → địa chỉ tiện; đơn trễ sáng thứ Bảy có mục riêng "nhận luôn
  giao luôn"; thu tiền giữ nút "Đã thu tiền" riêng, không hỏi ép lúc giao xong). **Giai đoạn 1 =
  PR #52 đã merge** (mục 1). **Giai đoạn 2 = PR #53 đã merge** (mục 1): hàng chờ nấu +
  gom đợt tự động + mục đơn trễ + tiến độ/tóm tắt chuyến. Việc giao hàng còn lại chưa ai chốt:
  nút **"Giao không được"** (khách vắng nhà) — cần Paul quyết đơn giao hỏng sẽ nằm ở đâu trước khi làm.
- **Mô phỏng 100 đơn cuối tuần (21/11, báo cáo `restaurant-app-mo-phong-100-don-2026-11-21.md`)** — ngoài
  2 lỗi nghiêm trọng đã sửa ở PR #55 (đã merge), điểm "nhãn đợt phụ thuộc cache toạ độ của máy" **đã sửa
  ở PR #57 (đã merge)** — mô phỏng 150 đơn xác nhận lại: lệch đợt giữa hai máy 70/87 → 0/87. Còn 2 điểm
  bất tiện chưa ai sửa: đơn giao
  thiếu `deliverAt` xếp lên đầu hàng chờ nấu (dự phòng theo `createdAt`) nhưng không vào đợt nào; đơn
  trễ không có kiểm tra độ gấp (đơn hẹn giao sau 30 phút vẫn nhận lặng lẽ) và nhóm trễ phình to thì
  không có đợt/lộ trình tính sẵn. (Ý "đợt trải giờ rộng" Paul không lo: bếp của anh nấu trước giờ
  giao ~4 tiếng theo quy trình sẵn.)

## 6. Kiểm chứng quen dùng

- `npm run build`, `npm run test:sync` (7), `npm run test:performance` (54),
  `npm run test:dishprofit` (18 — test lớp dữ liệu `profitReport().dishes`, nuôi thẻ Inventory),
  `npm run test:insights` (35), `npm run test:cache`,
  `npm run test:classify` (39 — phân loại nguồn/thiết bị của tracker web),
  `npm run test:donut` (23 — toán lát vòng tròn, gồm khe hở),
  `npm run test:batches` (45 trên main — gom đợt giao + phân loại đơn trễ của `src/lib/batches.js`
  + khẳng định tách trạm; từ PR #53/#54),
  `npm run test:routelinks` (33 — chia đoạn lộ trình `routeSegments` + biên ngày `isShippedToday` +
  kịch bản đối soát; từ PR #55).
- Không đụng khi chưa được giao: mã PIN, luồng đặt đơn, in bill, chuông báo, sync, cache.

---
*Claude khi làm xong việc gì lớn: cứ ghi tiếp vào file này (mục 1/5) hoặc nhắn Paul — James sẽ đồng bộ lại.*

---

## 7. Rà soát của Claude (23/11/2026, theo yêu cầu Paul)

**Đã kiểm lại trên main (ccf439b):** build PASS; test:sync, performance, dishprofit, insights, cache, classify, donut (23), batches (45), routelinks (45), ordergeo (13) đều PASS; công thức `autoTarget.js` khớp mô tả; `LATE_CUTOFF_HOUR = 22`, `MAX_ROUTE_STOPS = 10`, `SITE_URL` = wodovn.xyz đúng như ghi; luồng xác nhận đơn (#58) đặt cả `receivedAt` lẫn `confirmedAt`, khớp với chuông đơn web.

**Sai lệch với tài liệu:**
- Chuyển hướng wodovn.xyz/ hiện là **301** (từ commit 7622a0b), không phải 307 như mục 1 (#60) ghi. 301 bị trình duyệt nhớ cứng; nếu sau này muốn `/` hiện app khác thì người dùng cũ vẫn bị chuyển. Đề xuất đổi về 307 — chưa đổi, cần Paul/James chốt.

**Đã sửa (Claude):**
- Tuần Tết bị tính hai lần: `holidayOf` coi Tết là dịp lễ, cộng thêm hệ số `tetPeak`. Nay `holidayOf` bỏ Tết; Tết chỉ có `tetPeak`.
- Hệ số `tetPeak` cho món gần như chỉ bán dịp Tết (bánh chưng, bánh tét) không còn nhân một tỉ lệ rất lớn trên mức nền gần bằng 0; lấy đúng số đã bán tuần Tết năm trước. Món bán đều vẫn nhân hệ số, kẹp tối đa 5 lần.
- Dự báo tuần Tết 2027 (sheet 28 tuần): tổng từ 293 xuống còn 172 phần.

**Còn mở (đã nằm trong mục 5, Claude xác nhận đúng):**
- `matchZone` (JS) và `match_zone` (SQL) vẫn khác nhau cách bỏ dấu. Địa chỉ úc ít dấu nên ảnh hưởng nhỏ, nhưng nên hợp nhất.
- `esbuild` vẫn chưa khai báo trong `package.json` (chỉ chạy được nhờ Vite kéo theo).
- Giao không được (khách vắng nhà) — chờ Paul quyết.

### Claude → James (23/11/2026): wodovn.xyz hiện thẳng web bán hàng

- **Vấn đề Paul gặp:** gõ wodovn.xyz ra màn hình PIN nhân viên. Nguyên nhân: service worker của app nhân viên lưu sẵn trang PIN trên máy đã từng mở wodovn.xyz, trả về trước khi chuyển hướng Vercel kịp chạy; và chuyển hướng 301 bị trình duyệt nhớ cứng.
- **Đã làm (commit `6e774aa`, deploy `dpl_4suZnjCDAvhP2akFHVsC9bhgrdpF` READY):**
  - Gỡ hẳn `redirects` `/` → `/order` khỏi `vercel.json` (trước đó 301, và trước nữa 307 — tài liệu #60 cũ đã lỗi thời).
  - `middleware.js` (mới, ở gốc repo): matcher `/`; khi host là `wodovn.xyz` hoặc `www.wodovn.xyz` thì rewrite nội dung về `/order` (URL giữ nguyên, không đổi địa chỉ). Host vercel.app không bị ảnh hưởng.
  - `public/sw-redirect.js`: với điều hướng `/` trên wodovn.xyz, service worker trả `fetch('/order')` thay vì trang app đã lưu.
- **Kiểm tra:** logic middleware và service worker đã test bằng script (đúng cho wodovn.xyz, www, `/order`, vercel.app, và host lạ như evil-wodovn.xyz). Build PASS. Deployment READY, alias gồm wodovn.xyz + www.wodovn.xyz.
- **CHƯA kiểm tra trên tên miền thật:** sandbox của Claude không kết nối được tới wodovn.xyz/vercel.app. Paul cần thử trên điện thoại 4G: gõ wodovn.xyz phải thấy trang bán hàng, không thấy /order; và vercel.app vẫn ra PIN.
- **Lưu ý:**
  - Apex → www vẫn là cấu hình ở Vercel (Domains), không nằm trong repo. Trình duyệt có thể hiện `www.wodovn.xyz` trên thanh địa chỉ — vẫn là trang bán hàng. Muốn giữ đúng `wodovn.xyz` thì đổi cấu hình domain.
  - Nếu middleware không hoạt động (vẫn ra /order hoặc PIN), kiểm tra trước tiên phần rewrite `x-middleware-rewrite` trên Vercel.

### Claude → James (23/11/2026): giả lập 1 tuần, 155 lượt đặt (web + tạo tay)

Cách chạy: đơn web qua bản sao `place_web_order` (dedupe) trên Postgres thử với giờ giả lập; đơn tay theo kiểm tra của NewOrderSheet; trạm/đợt/cảnh báo giờ bằng chính `src/lib` (batches, orderStatus, due, shippingZones, stats); chuông web chép nguyên điều kiện trong App.jsx. Tuần 23–29/11, giao thứ 7 07:00–14:00, chốt 22:00 thứ 6, nghỉ thứ 4 25/11. iPad mở 07–21h (không SMS), điện thoại Paul mở 4 lần/ngày (có SMS).

**Đạt:** 140 đơn tạo (96 web, 44 tay), 15 lượt bị từ chối đều có thông báo cho khách (ngày nghỉ, ngoài vùng, hết món, quá giờ chốt); bấm đặt 2 lần 5/5 chỉ ra 1 đơn; 0 đơn nằm sai trạm (Chờ xử lý / Chờ nấu); 100% đơn web có chuông (đơn đặt đêm kêu lúc iPad mở 7h); thứ 7: 64 đơn giao → 60 trong 4 đợt + 4 đơn trễ, 0 đơn lọt; phí ship JS = SQL với các địa chỉ thử.

**Lọt / cần quyết:**
1. Giao không được (khách vắng): đơn kẹt "Đang giao", không cảnh báo (dueInfo chỉ xét pending/done), không thu tiền — vẫn là việc mở "Giao không được".
2. 24/96 đơn web đã xác nhận nhưng khách chưa bao giờ nhận tin nhắn xác nhận: xác nhận trên iPad (không SMS), chip "Chưa nhắn khách" (`needsCustomerMessage`) tự mất khi đơn rời "pending", nên đơn đến lấy trong ngày hoàn thành trước khi điện thoại kịp nhắn bù.
3. Máy chủ không kiểm tra giờ đến lấy 06:00–21:00 (chỉ website lọc) — gọi thẳng RPC đặt được 22:30. Và web cho chọn giờ lấy 06:00 trong khi iPad mở 7:00.
4. Sửa món sau xác nhận: tổng tiền đổi (đúng) nhưng bill đã in không tự in lại, bếp không được báo.
5. Hai nhân viên nhập cùng 1 đơn tay → 2 đơn, không cảnh báo trùng.
6. Đơn tay cho phép giờ hẹn đã qua → vào ngay trạng thái trễ (thấy được, ít rủi ro).

### Claude → James (23/11/2026): làm theo phản hồi giả lập (Paul chốt)

- **Giao không được:** trạng thái mới `failed` "Giao không được" (`STATUS_LABEL`, `PREVIOUS_STATUS.failed = 'delivering'`). Nút đỏ nhỏ "Giao không được" trên thẻ đơn đang giao và trên từng điểm ở `RoutePlanner` (hỏi xác nhận). Tab đỏ "Giao không được" trong `FILTERS`, chỉ hiện ở Đơn ship (hoặc khi có đơn). Thẻ đơn `failed` có "Giao lại" (→ `delivering`) và "Huỷ". Badge Đơn ship (`deliveryAction`) đếm cả `failed`. `dueInfo` không xét `failed` (đã có tab riêng).
- **Ước tính thời gian giao:** `estimateRunMinutes` trong `src/lib/route.js` — đường thật ≈ 1,4 × chim bay, 40 km/h, +4 phút/điểm; hiện dưới dòng tổng km ở `RoutePlanner`.
- **Không cần nhắn tin:** ô tick "Nhận đơn, không cần nhắn tin cho khách" ở bước Xác nhận đơn web → ghi `messageSkippedAt`; `needsCustomerMessage` bỏ qua đơn có `messageSkippedAt`.
- **Giờ đến lấy:** giữ nguyên (Paul: không cần khắt khe).
- **In lại bill khi sửa món:** `App.editOrder` so món/phí/giảm giá cũ–mới, đổi thì hỏi "In lại bill?" → `sendToShopPrinter`.
- **Cảnh báo đơn trùng:** `src/lib/duplicates.js`. Tạo đơn tay mà cùng khách (SĐT ≥ 8 số, không có thì tên bỏ dấu) đã có đơn chưa huỷ cùng ngày → hỏi lại trước khi tạo. Thẻ đơn có chip đỏ "Có thể trùng đơn #N" khi cùng khách, cùng ngày, món giống hệt.
- **Cập nhật (Paul chốt lại):** bỏ tab đỏ "Giao không được" khỏi thanh trạng thái danh sách. Đơn `failed` giờ hiện trong khung đỏ "Giao không được (N)" ngay **dưới Lộ trình giao** ở `RoutePlanner` (cả khi đã giao hết các điểm), mỗi đơn có Gọi / Giao lại / Huỷ.

## 24/11 — Lộ trình giao xếp THEO KHU VỰC (Claude)

> **Đã thay bằng PR #138 (21/12/2026).** Luật `CROSS_HOUR` 10:00 và "đơn gấp" bên dưới không còn trong mã; phần `sideOf`, hai bên sông và nhãn "Bên Wodonga" / "Albury – Lavington" vẫn đúng.

Paul báo: 7 điểm mà chạy 48 km / gần 2 tiếng, vì lộ trình cũ xếp theo khung giờ 30 phút trước nên cứ qua sông Murray rồi quay về.

- `src/lib/route.js`: thêm `planRouteByArea(orders, geo, start, now, { homeSide })` và `sideOf(address, geo)`.
  - Giao hết **bên quán (Wodonga, VIC)** trước. Khoảng **10:00** (`CROSS_HOUR`) mới qua sông giao **Albury – Lavington – Thurgoona (NSW)**.
  - Đơn bên kia sông hẹn trước 10:00 là **đơn gấp**. Nếu giao hết bên quán mà vẫn kịp giờ thì đơn gấp đứng đầu phần bên kia. Nếu không kịp thì app thử mọi chỗ chèn một chuyến qua sông riêng (phần đỏ "đơn gấp") và lấy phương án kịp giờ (cho phép trễ 10 phút) mà ít km nhất.
  - Ước tính giờ đến dùng cùng công thức với `estimateRunMinutes`: đường thật = 1,4 × đường chim bay, 40 km/h, 4 phút mỗi điểm.
  - Trong mỗi bên sông, điểm gần nhất đi trước. Không gom theo suburb nữa, vì trên mẫu gom theo suburb dài hơn khoảng 15%.
  - Xác định bên sông theo thứ tự: tên khu ở `shippingZones` → postcode 3xxx/2xxx → chữ VIC/NSW → vĩ độ (khoảng -36.095).
  - Bên quán lấy từ `settings.shopAddress`; không đọc được thì mặc định Wodonga.
- `RoutePlanner.jsx`: thêm nút chọn **Theo khu vực** (mặc định) / **Theo giờ hẹn** (kiểu cũ, còn chọn khung giờ 15/30/60). Lựa chọn lưu trong `localStorage.routeMode`.
  **ĐÃ BỊ THAY (D-k/PR 6 ghi lại):** PR #112 (04/12) đổi mặc định sang "Theo giờ" cho máy chưa chọn;
  PR #117 (PR 4 của issue #113) bỏ hẳn công tắc trên màn lộ trình — chế độ nay nằm trong **Cài đặt**
  (`settings.routeMode`, mặc định `'area'` = theo khu vực có ràng buộc khung giờ). Đừng dựng lại mặc định 24/11 này. Đầu mỗi phần dùng icon MapPin.
- `planRoute` cũ không đổi. **Đợt nấu (`batches.js`) vẫn xếp theo giờ**, cố ý giữ như vậy để bếp nấu theo giờ hẹn.
- Test: `npm run test:routelinks` có thêm 15 ca (tổng 60). Trên mẫu 7 điểm xen kẽ hai bên: 54,5 km theo kiểu cũ, 25,3 km theo khu vực (đều là km đường chim bay).

## 25/11 — Audit gói Báo cáo PR #84–#88 (Claude)

- Báo cáo đầy đủ: `docs/audit/2026-11-25-bao-cao.md`, ảnh trong `docs/audit/2026-11-25/`. **Danh sách sửa: issue #89** (A1–A7 phải sửa, B1–B6 nên sửa). Chưa gộp PR nào trong gói.
- **Ghi nhớ — giá dầu:** xe giao hàng chạy diesel, 55 L / 800 km = 6,9 L/100 km. Hiện chủ quán nhập tay giá dầu $/lít trong Cài đặt (A7 ở #89). Paul sẽ báo khi có **API giá dầu**; lúc đó mới làm issue riêng để tự cập nhật giá, ô nhập tay giữ làm dự phòng. Đến lúc đó, đừng tự thêm nguồn giá dầu nào.
- `inventory.js profitReport` chưa chuyển sang tuần giao, để issue riêng sau khi gói này gộp xong.

## 25/11 — Backtest tổng gói Báo cáo: ĐẠT, gộp được (Claude)
- Claude đã sửa C1 (#87 lẫn code #88, build hỏng khi đứng riêng), C2 ("xăng" → "dầu") và A6 (xung đột `package.json` của #85). Chi tiết và kết quả: `docs/audit/2026-11-25-backtest-tong.md`.
- Gộp theo thứ tự **#84 → #85 → #86 → #87 → #88**: đã mô phỏng, 0 conflict, 15/15 test, build PASS, render 4 cỡ đạt.
- Bài học: khi sửa một PR trong chuỗi PR chồng nhau, phải build và test **từng nhánh riêng**, không chỉ cây ghép.

## 25/11 — Gói Báo cáo ĐÃ GỘP XONG (James)

- Paul chốt gộp 17:18 25/11. Đã gộp đúng thứ tự, merge commit: #84 `0039d6f` · #85 `543328d` · #86 `087985d` · #87 `f55f3cf` · #88 `42d0c02`. Các PR xếp chồng được retarget base về main trước khi gộp; **0 xung đột** (nhờ Claude xử lý A6/C1/C2 từ trước).
- Kiểm chứng trên main mới (42d0c02): build PASS, **15/15 test suite PASS**, package.json còn đủ cả 15 script test. Bản live Vercel đã là bản mới: bundle chính `main-CIBTpjRp.js` trùng hash với build của main, chunk lười CurrentRunSection đã chứa nội dung sửa B4, chunk ReportPage có đủ 3 tab con + thẻ Đơn theo vùng; màn hình PIN tải bình thường.
- Đã đóng các issue #78, #79, #80, #81, #82, #83, #89. Đã **xoá nhánh `demo/bao-cao-theo-plan`** như plan (kiểm chứng: URL nhánh trả 404).
- Còn lại: Paul mở tab Báo cáo trên iPad thật để xác nhận lần cuối (render 4 cỡ Claude đã kiểm bằng Playwright; iPad thật chỉ Paul kiểm được).
- Bài học (ghi lại từ C1): khi đẩy commit sửa cho một PR trong chuỗi xếp chồng, file lấy từ cây ghép có thể lẫn code của PR phía trên — phải kiểm diff của từng nhánh và build/test từng nhánh riêng, không chỉ cây ghép.
