// (Tuỳ chọn, mặc định TẮT) Nhờ Claude đọc tin đặt món khi khách viết lạ, vd "cho 1 ký cuốn với 2 khoanh chả lụa".
// Chỉ trả về id món có trong thực đơn đang bán + số lượng. Bot vẫn hiện giỏ hàng và tóm tắt đơn,
// khách phải bấm "Xác nhận đặt" thì mới tạo đơn, nên AI đọc sai cũng không thành đơn sai.
// Bật bằng biến BOT_AI=1 trên Vercel (cần ANTHROPIC_API_KEY, đã có cho tab Báo cáo).
const SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: { id: { type: 'string' }, qty: { type: 'number' } },
        required: ['id', 'qty'],
        additionalProperties: false,
      },
    },
  },
  required: ['items'],
  additionalProperties: false,
};

const SYSTEM =
  'You read a customer message to a Vietnamese home-food shop and list the dishes they want to order. ' +
  'Use ONLY ids from the menu given. Include a dish only if the message clearly asks for it. ' +
  'Quantity: number of portions as written (0.5 allowed only for dishes sold by kg). ' +
  'If the message is a question, a greeting, or you are unsure, return an empty list. Never guess.';

export function claudeParser({ apiKey, model = 'claude-haiku-5-5' }) {
  let client = null;
  return async (text, menu) => {
    if (!apiKey || !menu.length) return [];
    if (!client) {
      const { default: Anthropic } = await import('@anthropic-ai/sdk');
      client = new Anthropic({ apiKey, timeout: 6000, maxRetries: 0 });
    }
    const list = menu.map((m) => `${m.id} | ${m.name}${m.portion ? ` (${m.portion})` : ''}`).join('\n');
    const msg = await client.messages.create({
      model,
      max_tokens: 400,
      output_config: { format: { type: 'json_schema', schema: SCHEMA } },
      system: SYSTEM,
      messages: [{ role: 'user', content: `Menu (id | name):\n${list}\n\nCustomer message:\n${String(text).slice(0, 500)}` }],
    });
    const out = msg.content.find((b) => b.type === 'text')?.text ?? '{}';
    return JSON.parse(out).items ?? [];
  };
}
