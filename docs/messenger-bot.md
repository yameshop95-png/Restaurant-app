# Bot Messenger của quán: cách cài đặt

Bot trả lời khách nhắn vào Page quán trên Messenger: gửi thực đơn tuần này, nhận đặt món, hỏi đến lấy hay giao, giờ, tên, số điện thoại, rồi tạo đơn.
Đơn tạo ra giống hệt đơn đặt trên trang web, nên hiện ngay trong app quán (nguồn "Website", ghi chú bắt đầu bằng `[Messenger]`), có chuông báo và in phiếu như đơn web.

Thực đơn bot gửi lấy thẳng từ app quán. Tuần nào bạn sửa món, giá hay đánh dấu hết món trong app thì bot cũng đổi theo, không phải sửa gì ở bot.

## Những gì bot làm và không làm

- Chỉ trả lời khi khách nhắn trước. Bot không tự nhắn quảng cáo cho ai (luật của Meta: chỉ được trả lời trong 24 giờ kể từ tin nhắn cuối của khách).
- Khách hỏi về dị ứng, thành phần, hoặc bấm "Gặp nhân viên": bot báo khách là có người sẽ trả lời, rồi im lặng 12 giờ với khách đó.
- Khi bạn hoặc nhân viên trả lời tay trong hộp thư Page (Meta Business Suite), bot tự im lặng 12 giờ với khách đó để không chen ngang.
- Khách bấm lại "Xem thực đơn" hoặc "Đặt món" thì bot chạy lại.
- Đơn chỉ được tạo khi khách bấm "Xác nhận đặt". Bấm hai lần cũng chỉ ra một đơn.
- Giá, phí ship, giờ chốt, ngày nghỉ đều do máy chủ của app kiểm tra lại, giống trang web. Bot không tự quyết giá.
- Bot không hỏi khách có muốn nhận tin khuyến mãi không, và không đánh dấu đồng ý nhận tin.

## Phần code (đã viết sẵn, chưa đưa lên)

| File | Việc |
| --- | --- |
| `api/messenger.js` | Địa chỉ webhook Meta gọi tới: `https://<tên miền của bạn>/api/messenger` |
| `src/bot/*` | Luồng trò chuyện, đọc tên món, giờ, tiếng Việt / tiếng Anh |
| `sql/messenger_bot.sql` | Tạo bảng `bot_sessions` để bot nhớ khách đang đặt tới đâu |
| `scripts/messenger-setup.mjs` | Cài nút "Bắt đầu", lời chào và menu cố định trên Messenger |
| `sql/web_order_dedupe.sql` | Thêm khung giờ ship: mỗi khung 15 phút chỉ 1 đơn giao, hàm `delivery_slots` cho web và bot |
| `src/lib/deliverySlots.js` | Quy tắc khung giờ ship dùng chung cho website, bot và app quán |
| `tests/messenger-bot/run.mjs` | 46 bài thử: `npm run test:messengerbot` |

## Các bước bạn tự làm

Mỗi bước dưới đây cần tài khoản của bạn, hoặc là bước chỉ chủ Page được làm. Token và mật khẩu chỉ dán vào Vercel hoặc Meta, không dán vào chat với ai, kể cả với mình.

### Bước 1. Tạo tài khoản Meta for Developers

1. Vào https://developers.facebook.com, đăng nhập bằng Facebook đang quản trị Page quán.
2. Bấm **Get Started** và làm theo (xác minh số điện thoại hoặc email nếu Meta hỏi).

### Bước 2. Tạo app

1. Vào **My Apps → Create App**.
2. Đặt tên app (vd "Quan bot"), điền email liên hệ.
3. Ở phần chọn mục đích (use case), chọn **Engage with customers on Messenger from Meta**.
4. Nếu Meta hỏi Business portfolio, chọn portfolio đang chứa Page quán.
5. Bấm tạo app. App mới ở chế độ thử (Development): bot chỉ trả lời những ai có vai trò trong app, tức là bạn.

### Bước 3. Đặt biến môi trường trong Vercel

Vào Vercel → project của app quán → **Settings → Environment Variables**, thêm (chọn môi trường Production):

| Tên | Lấy ở đâu |
| --- | --- |
| `META_VERIFY_TOKEN` | Bạn tự nghĩ một chuỗi dài bất kỳ (vd 30 ký tự ngẫu nhiên). Ghi lại để dùng ở bước 5. |
| `META_APP_SECRET` | Meta: **App settings → Basic → App secret** (bấm Show) |
| `META_APP_ID` | Meta: **App settings → Basic → App ID** |
| `META_PAGE_TOKEN` | Lấy ở bước 4 |

`SUPABASE_SERVICE_KEY` đã có sẵn trong Vercel (dùng cho sao lưu), bot dùng lại.
Muốn tắt bot ngay lúc nào cũng được: thêm `BOT_ENABLED` = `0` rồi Redeploy.

### Bước 4. Nối Page và lấy Page token

1. Trong app Meta, mở use case **Engage with customers on Messenger → Customize → Messenger API Settings**.
2. Mục **Generate access tokens**: bấm **Connect** (hoặc Add Page), chọn Page quán, cho phép các quyền Meta hỏi.
3. Bấm **Generate** cạnh Page quán, chép token, dán vào `META_PAGE_TOKEN` trong Vercel. Không lưu token ở chỗ khác.

### Bước 5. Tạo bảng cho bot và đưa code lên

1. Supabase → project của app quán → **SQL Editor**, dán nội dung file `sql/messenger_bot.sql`, bấm **Run**. Dòng cuối trả về `bot_sessions | true` là được.
1. Cũng trong SQL Editor, dán **toàn bộ** file `sql/web_order_dedupe.sql` (đã thêm khung giờ ship), bấm **Run**. Dòng cuối phải ra ba chữ `t`. Chạy file này cùng lúc với lúc đưa code lên: web và bot bản mới cần hàm `delivery_slots` để biết giờ nào còn trống.
2. Đưa code bot lên (merge nhánh bot), đợi Vercel deploy xong.

### Bước 6. Cài webhook trên Meta

1. Vẫn ở **Messenger API Settings**, mục **Configure webhooks**:
   - **Callback URL**: `https://<tên miền của bạn>/api/messenger` (vd `https://www.wodovn.xyz/api/messenger`)
   - **Verify token**: đúng chuỗi `META_VERIFY_TOKEN` ở bước 3
   - Bấm **Verify and save**. Nếu báo lỗi, kiểm tra lại verify token và đã Redeploy Vercel sau khi thêm biến chưa.
2. Ở dòng Page quán, bấm **Add subscriptions** và tick: `messages`, `message_echoes`, `messaging_postbacks`.

### Bước 7. Cài nút Bắt đầu và menu (một lần)

Trên máy tính có cài Node, trong thư mục code:

```
META_PAGE_TOKEN=dán-token-vào-đây node scripts/messenger-setup.mjs
```

Thấy "Xong" là được. Lệnh này đổi lời chào và menu khách thấy trên Messenger của Page, nên chạy khi đã sẵn sàng.

### Bước 8. Thử

1. Dùng chính Facebook của bạn nhắn vào Page: "menu", rồi thử đặt 1 món, chọn đến lấy.
2. Mở app quán, thấy đơn mới có ghi chú `[Messenger]`. Huỷ đơn thử đó trong app.
3. Thử trả lời tay khách trong hộp thư Page: bot phải im lặng với khách đó.

### Bước 9. Mở cho khách thật

Ở chế độ thử, bot chỉ trả lời người có vai trò trong app. Để khách thật dùng được:

1. **App settings → Basic**: thêm icon app (vuông, 512–1024 px), **Privacy Policy URL**, và **User data deletion** (một trang hướng dẫn khách xin xoá dữ liệu). Trang web quán hiện chưa có trang chính sách riêng tư, cần làm thêm trang này.
2. Chuyển app sang **Live** (Publish).
3. Nhờ một người không có vai trò trong app nhắn thử vào Page.
4. Nếu người đó không nhận được trả lời: vào **App Review → Permissions and Features**, xin **Advanced Access** cho `pages_messaging` (Meta yêu cầu quay video bot đang chạy và giải thích bot dùng để làm gì). Có thể Meta cũng yêu cầu xác minh doanh nghiệp (Business Verification).

Meta có lúc ghi là không cần duyệt nếu app chỉ trả lời tin nhắn cho Page của chính bạn, có lúc lại ghi là cần, nên cách chắc nhất là thử ở bước 3.

## Rủi ro nên biết

- **Gói Vercel**: gói Hobby (miễn phí) của Vercel chỉ cho dùng cá nhân, không dùng cho việc kinh doanh. Nếu app quán đang ở gói Hobby, bot nhận đơn là thêm một lý do nên lên gói Pro.
- **Bot có thể hiểu sai**: tin nhắn viết lạ có thể bị đọc sai món hoặc số lượng. Bot luôn đọc lại đơn và khách phải bấm "Xác nhận đặt", nhưng bạn vẫn nên lướt qua đơn `[Messenger]` trước khi làm.
- **Meta có thể từ chối duyệt** hoặc đổi luật. Khi đó bot vẫn chạy với chính bạn, khách thì không.
- **Token hết hạn hoặc bị thu hồi** (đổi mật khẩu Facebook, gỡ quyền app): bot ngừng trả lời. Lấy token mới như bước 4.
- **Nhờ Claude đọc tin khó** (`BOT_AI=1`) tốn phí API mỗi tin và tin khách được gửi sang Anthropic để đọc. Mặc định tắt.

## Tuỳ chỉnh

| Biến | Ý nghĩa |
| --- | --- |
| `BOT_PICKUP_SLOTS` | Giờ gợi ý lấy hàng, vd `07:00,08:00,09:00,10:00,12:00` |
| `BOT_PAUSE_HOURS` | Số giờ bot im lặng sau khi nhân viên trả lời tay (mặc định 12) |
| `BOT_ENABLED` | `0` để tắt bot |
| `BOT_AI` | `1` để nhờ Claude đọc tin đặt món viết lạ |

## Khung giờ ship

- Mỗi khung 15 phút chỉ nhận **1 đơn giao**. Khách trước chọn 7h thì khách sau chỉ thấy 7h15, 7h30… Đơn đến lấy không giới hạn.
- Website và bot chỉ đưa giờ còn trống. Máy chủ kiểm tra lại lúc tạo đơn, nên hai khách bấm cùng lúc cũng không lấy trùng được; người chậm hơn được báo khung vừa bị lấy và chọn sẵn giờ trống gần nhất.
- App quán: nhập tay vào khung đã có đơn thì hiện cảnh báo (đơn nào đang giữ khung, giờ trống gần nhất, nút "Dùng …"), **vẫn lưu được**.
- Đơn đã huỷ và đơn "chưa hẹn giờ" không giữ khung.
- Giờ "trễ" của đơn web giao bây giờ là cuối khung 15 phút (đơn 7h trễ sau 7h15), không phải cuối cả buổi giao.
- Đổi số phút một khung hoặc số đơn mỗi khung: thêm `"deliverySlotMinutes": 15` / `"deliverySlotMax": 1` vào `webOrdering` trong bảng `shop_settings` (chưa có ô trong Cài đặt).
