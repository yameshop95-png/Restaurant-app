// Nói chuyện với Messenger (Graph API của Meta): kiểm tra chữ ký, gửi tin, đọc tên khách.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const GRAPH = 'https://graph.facebook.com';

// Meta ký mỗi lần gọi webhook bằng App Secret (header X-Hub-Signature-256: sha256=...).
// Sai chữ ký = không phải Meta gửi → bỏ qua.
export function verifySignature(rawBody, header, appSecret) {
  if (!appSecret || !header || !String(header).startsWith('sha256=')) return false;
  const expected = createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const got = String(header).slice(7).toLowerCase();
  if (got.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(got), Buffer.from(expected));
}

// { text, quick: [{ title, payload } | { type: 'phone' }] } → tin nhắn theo định dạng Messenger
export function toMessage({ text, quick }) {
  const message = { text: String(text).slice(0, 2000), metadata: 'bot' };
  if (quick?.length) {
    message.quick_replies = quick.map((q) =>
      q.type === 'phone'
        ? { content_type: 'user_phone_number' }
        : { content_type: 'text', title: String(q.title).slice(0, 20), payload: String(q.payload).slice(0, 1000) },
    );
  }
  return message;
}

async function graph(path, { method = 'GET', body, token, version, fetchImpl = fetch }) {
  const res = await fetchImpl(`${GRAPH}/${version}/${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(`Graph API ${res.status}: ${data?.error?.message ?? 'lỗi không rõ'}`);
    err.code = data?.error?.code;
    throw err;
  }
  return data;
}

// Chỉ trả lời tin khách vừa gửi (messaging_type RESPONSE, trong 24 giờ), không bao giờ tự nhắn trước.
export function sendMessage(psid, msg, opts) {
  return graph('me/messages', {
    ...opts,
    method: 'POST',
    body: { recipient: { id: psid }, messaging_type: 'RESPONSE', message: toMessage(msg) },
  });
}

export function sendTyping(psid, opts) {
  return graph('me/messages', { ...opts, method: 'POST', body: { recipient: { id: psid }, sender_action: 'typing_on' } }).catch(() => null);
}

// Tên trên Facebook của khách, để gợi ý ô "tên người nhận". Lỗi thì thôi.
export async function profileName(psid, opts) {
  try {
    const p = await graph(`${encodeURIComponent(psid)}?fields=first_name,last_name`, opts);
    return [p.first_name, p.last_name].filter(Boolean).join(' ') || null;
  } catch {
    return null;
  }
}

// Biến webhook của Meta thành danh sách việc cần làm:
//   { kind: 'input', psid, input } — khách nhắn / bấm nút
//   { kind: 'human', psid }       — nhân viên vừa trả lời tay từ hộp thư Page (bot tạm dừng)
export function eventsOf(body, appId) {
  const jobs = [];
  if (body?.object !== 'page') return jobs;
  for (const entry of body.entry ?? []) {
    for (const ev of entry.messaging ?? []) {
      const m = ev.message;
      if (m?.is_echo) {
        // Tin do Page gửi. Tin của chính bot có app_id của app này (và metadata 'bot').
        const fromBot = m.metadata === 'bot' || (appId && String(m.app_id ?? '') === String(appId));
        if (!fromBot && ev.recipient?.id) jobs.push({ kind: 'human', psid: ev.recipient.id, ts: ev.timestamp });
        continue;
      }
      const psid = ev.sender?.id;
      if (!psid) continue;
      if (ev.postback) {
        jobs.push({ kind: 'input', psid, ts: ev.timestamp, input: { payload: ev.postback.payload, text: '', mid: ev.postback.mid } });
      } else if (m) {
        if (m.quick_reply?.payload && m.quick_reply.payload !== m.text && !/^\+?[\d\s()-]{8,}$/.test(m.quick_reply.payload)) {
          jobs.push({ kind: 'input', psid, ts: ev.timestamp, input: { payload: m.quick_reply.payload, text: m.text ?? '', mid: m.mid } });
        } else if (m.text) {
          // Nút "số điện thoại" của Messenger gửi số trong cả text lẫn payload: coi như khách gõ số
          jobs.push({ kind: 'input', psid, ts: ev.timestamp, input: { text: m.quick_reply?.payload || m.text, mid: m.mid } });
        } else if (m.attachments?.length) {
          const like = m.sticker_id === 369239263222822 || m.sticker_id === 369239343222814 || m.sticker_id === 369239383222810;
          jobs.push({ kind: 'input', psid, ts: ev.timestamp, input: { text: '', attachment: like ? 'like' : 'file', mid: m.mid } });
        }
      }
    }
  }
  return jobs.sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0));
}
