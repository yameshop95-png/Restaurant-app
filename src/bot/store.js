// Dữ liệu của bot trên Supabase của quán.
//  - Thực đơn + cài đặt: hàm công khai public_shop (giống website), nên chủ quán sửa món / còn / hết trong app là bot thấy ngay.
//  - Tạo đơn: hàm công khai place_web_order (giống website): máy chủ tự tính giá, phí ship, kiểm tra giờ, chống spam.
//  - Trạng thái từng cuộc trò chuyện: bảng bot_sessions (sql/messenger_bot.sql), chỉ đọc / ghi bằng khoá service_role.

export function supabaseStore({ url, publishableKey, serviceKey, fetchImpl = fetch }) {
  const pub = { apikey: publishableKey, Authorization: `Bearer ${publishableKey}`, 'Content-Type': 'application/json' };
  const svc = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' };
  let shopCache = null;

  async function rpc(name, body) {
    const res = await fetchImpl(`${url}/rest/v1/rpc/${name}`, { method: 'POST', headers: pub, body: JSON.stringify(body ?? {}) });
    if (!res.ok) throw new Error(`${name} lỗi ${res.status}`);
    return res.json();
  }

  return {
    // Giữ thực đơn 60 giây để không gọi máy chủ mỗi tin nhắn
    async shop(now = Date.now()) {
      if (shopCache && now - shopCache.at < 60000) return shopCache.data;
      const data = await rpc('public_shop');
      shopCache = { at: now, data };
      return data;
    },
    placeOrder: (payload) => rpc('place_web_order', { payload }),
    // Khung giờ ship đã đầy của một ngày (chỉ giờ, không có thông tin khách)
    deliverySlots: (day) => rpc('delivery_slots', { p_day: day }),

    async load(psid) {
      const res = await fetchImpl(`${url}/rest/v1/bot_sessions?psid=eq.${encodeURIComponent(psid)}&select=state`, { headers: svc });
      if (!res.ok) throw new Error(`Đọc bot_sessions lỗi ${res.status}`);
      const rows = await res.json();
      return rows[0]?.state ?? null;
    },

    async save(psid, state) {
      const res = await fetchImpl(`${url}/rest/v1/bot_sessions?on_conflict=psid`, {
        method: 'POST',
        headers: { ...svc, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ psid, state, updated_at: new Date().toISOString() }),
      });
      if (!res.ok) throw new Error(`Ghi bot_sessions lỗi ${res.status}`);
      // Thỉnh thoảng xoá cuộc trò chuyện im lặng quá 60 ngày (tên, SĐT khách không giữ lâu hơn cần thiết)
      if (Math.random() < 0.02) {
        const cutoff = new Date(Date.now() - 60 * 86400000).toISOString();
        await fetchImpl(`${url}/rest/v1/bot_sessions?updated_at=lt.${cutoff}`, { method: 'DELETE', headers: svc }).catch(() => null);
      }
    },
  };
}
