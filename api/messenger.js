// Webhook bot Messenger của quán (Vercel Serverless Function, địa chỉ /api/messenger).
// Hướng dẫn cài đặt: docs/messenger-bot.md
//
// Biến môi trường cần đặt trong Vercel (Settings → Environment Variables), KHÔNG dán vào chat hay vào code:
//   META_VERIFY_TOKEN     chuỗi bí mật tự đặt, điền giống hệt vào ô "Verify token" khi cài webhook trên Meta
//   META_APP_SECRET       App Secret của app Meta (App settings → Basic)
//   META_APP_ID           App ID của app Meta (để nhận ra tin bot tự gửi)
//   META_PAGE_TOKEN       Page access token của Page quán
//   SUPABASE_SERVICE_KEY  đã có sẵn (dùng cho sao lưu); bot dùng để lưu trạng thái trò chuyện
// Tuỳ chọn:
//   BOT_ENABLED=0         tắt bot ngay (webhook vẫn trả 200 cho Meta nhưng không trả lời khách)
//   BOT_PICKUP_SLOTS      giờ gợi ý lấy hàng thứ 7, vd "07:00,08:00,09:00,10:00,12:00"
//   BOT_PAUSE_HOURS       số giờ bot im lặng sau khi nhân viên trả lời tay / khách xin gặp người (mặc định 12)
//   BOT_AI=1              nhờ Claude đọc tin đặt món viết lạ (cần ANTHROPIC_API_KEY)
//   GRAPH_API_VERSION     mặc định v26.0
import { handle } from '../src/bot/engine.js';
import { eventsOf, profileName, sendMessage, sendTyping, verifySignature } from '../src/bot/messenger.js';
import { supabaseStore } from '../src/bot/store.js';
import { claudeParser } from '../src/bot/ai.js';
import { DISHES } from '../src/site/data/dishes.js';

const env = process.env;
const SUPABASE_URL = env.VITE_SUPABASE_URL || 'https://hgkqcswzggsbpusrhpue.supabase.co';
const PUBLISHABLE = env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_qm7OXVxaPuwAhAB2zjOXow_7zBFNnON';
const SITE_URL = env.BOT_SITE_URL || 'https://www.wodovn.xyz/order';

let store = null;
let ai = null;

// Cần đúng nội dung Meta gửi để kiểm tra chữ ký: đọc luồng dữ liệu TRƯỚC khi chạm vào req.body
// (Vercel đọc req.body kiểu "lười", chạm vào là luồng bị đọc mất).
async function readRaw(req) {
  const chunks = [];
  try {
    for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  } catch {
    // luồng đã bị đọc
  }
  if (chunks.length) return Buffer.concat(chunks).toString('utf8');
  const b = req.body;
  if (typeof b === 'string') return b;
  if (Buffer.isBuffer(b)) return b.toString('utf8');
  return b ? JSON.stringify(b) : '';
}

export default async function handler(req, res) {
  // 1) Meta kiểm tra webhook khi cài đặt
  if (req.method === 'GET') {
    const q = req.query ?? Object.fromEntries(new URL(req.url, 'http://x').searchParams);
    if (q['hub.mode'] === 'subscribe' && env.META_VERIFY_TOKEN && q['hub.verify_token'] === env.META_VERIFY_TOKEN) {
      return res.status(200).send(String(q['hub.challenge'] ?? ''));
    }
    return res.status(403).send('forbidden');
  }
  if (req.method !== 'POST') return res.status(405).send('method not allowed');

  // 2) Chỉ nhận tin có chữ ký đúng của Meta
  const raw = await readRaw(req);
  if (!verifySignature(raw, req.headers['x-hub-signature-256'], env.META_APP_SECRET)) {
    return res.status(401).send('bad signature');
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return res.status(400).send('bad json');
  }
  if (body.object !== 'page') return res.status(404).send('not a page event');

  const missing = ['META_PAGE_TOKEN', 'SUPABASE_SERVICE_KEY'].filter((k) => !env[k]);
  if (missing.length || env.BOT_ENABLED === '0') {
    if (missing.length) console.error('messenger bot: thiếu biến môi trường', missing.join(', '));
    return res.status(200).send('ok');
  }

  store ??= supabaseStore({ url: SUPABASE_URL, publishableKey: PUBLISHABLE, serviceKey: env.SUPABASE_SERVICE_KEY });
  if (env.BOT_AI === '1' && env.ANTHROPIC_API_KEY) ai ??= claudeParser({ apiKey: env.ANTHROPIC_API_KEY, model: env.BOT_AI_MODEL || undefined });
  const graph = { token: env.META_PAGE_TOKEN, version: env.GRAPH_API_VERSION || 'v26.0' };
  const config = {
    siteUrl: SITE_URL,
    pauseHours: Number(env.BOT_PAUSE_HOURS) || 12,
    pickupSlots: env.BOT_PICKUP_SLOTS ? env.BOT_PICKUP_SLOTS.split(',').map((x) => x.trim()).filter((x) => /^\d{2}:\d{2}$/.test(x)) : null,
  };

  // Meta cần trả lời trong 5 giây: xử lý gọn rồi trả 200. Lỗi một khách không làm hỏng khách khác.
  for (const job of eventsOf(body, env.META_APP_ID)) {
    try {
      const state = (await store.load(job.psid)) ?? {};
      if (job.kind === 'human') {
        // Nhân viên vừa nhắn tay từ hộp thư Page: bot im lặng để không chen ngang
        state.pausedUntil = new Date(Date.now() + config.pauseHours * 3600000).toISOString();
        await store.save(job.psid, state);
        continue;
      }
      sendTyping(job.psid, graph);
      const shopData = await store.shop();
      const input = { ...job.input };
      if (!state.profileName && !state.profileTried) {
        input.profileName = await profileName(job.psid, graph);
        state.profileTried = true;
      }
      const { state: next, out } = await handle({
        state,
        input,
        shop: shopData.shop ?? {},
        menu: shopData.menu ?? [],
        dishes: DISHES,
        now: new Date(),
        config,
        deps: { placeOrder: store.placeOrder, deliverySlots: store.deliverySlots, aiParse: ai ?? undefined },
      });
      // Lưu trước rồi mới gửi, để Meta gửi lại tin cũ thì bot nhận ra và không làm lại
      await store.save(job.psid, next);
      for (const msg of out) await sendMessage(job.psid, msg, graph);
    } catch (e) {
      console.error('messenger bot:', e?.message ?? e);
    }
  }
  return res.status(200).send('ok');
}
