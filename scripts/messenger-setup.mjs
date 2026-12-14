// Cài nút "Bắt đầu", lời chào và menu cố định cho Page quán trên Messenger.
// Chạy MỘT lần sau khi webhook đã hoạt động (xem docs/messenger-bot.md, bước 7):
//
//   META_PAGE_TOKEN=... node scripts/messenger-setup.mjs
//
// Token chỉ đặt trong biến môi trường lúc chạy, không ghi vào file này và không dán vào chat.
// Lệnh này thay đổi những gì khách thấy trên Messenger của Page, nên chỉ chạy khi đã sẵn sàng.
const token = process.env.META_PAGE_TOKEN;
const version = process.env.GRAPH_API_VERSION || 'v26.0';
if (!token) {
  console.error('Thiếu META_PAGE_TOKEN. Chạy: META_PAGE_TOKEN=... node scripts/messenger-setup.mjs');
  process.exit(1);
}

const profile = {
  get_started: { payload: 'START' },
  greeting: [
    {
      locale: 'default',
      text: 'Chào {{user_first_name}}! Đây là trợ lý tự động của quán: xem thực đơn tuần này và đặt món ngay trong Messenger. Cần gặp người thật thì bấm "Gặp nhân viên".',
    },
    {
      locale: 'en_US',
      text: "Hi {{user_first_name}}! I'm the shop's automated assistant: see this week's menu and order right here in Messenger. Tap \"Talk to staff\" anytime to reach a person.",
    },
  ],
  persistent_menu: [
    {
      locale: 'default',
      composer_input_disabled: false,
      call_to_actions: [
        { type: 'postback', title: 'Thực đơn tuần này', payload: 'MENU' },
        { type: 'postback', title: 'Đặt món', payload: 'ORDER' },
        { type: 'postback', title: 'Giao hàng & giờ lấy', payload: 'INFO' },
        { type: 'postback', title: 'Gặp nhân viên', payload: 'HUMAN' },
      ],
    },
    {
      locale: 'en_US',
      composer_input_disabled: false,
      call_to_actions: [
        { type: 'postback', title: "This week's menu", payload: 'MENU' },
        { type: 'postback', title: 'Order', payload: 'ORDER' },
        { type: 'postback', title: 'Delivery & pickup', payload: 'INFO' },
        { type: 'postback', title: 'Talk to staff', payload: 'HUMAN' },
      ],
    },
  ],
};

const res = await fetch(`https://graph.facebook.com/${version}/me/messenger_profile`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify(profile),
});
const body = await res.json().catch(() => ({}));
if (!res.ok || body.error) {
  console.error('Meta từ chối:', body.error?.message ?? res.status);
  process.exit(1);
}
console.log('Xong: đã cài nút Bắt đầu, lời chào và menu cố định.');
