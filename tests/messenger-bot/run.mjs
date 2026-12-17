// Chạy test bot Messenger: đọc món, giờ giấc, cả luồng đặt đơn (đến lấy / giao), tạm dừng khi gặp nhân viên,
// chữ ký Meta và webhook. Không cần mạng, không cần cài thêm gói. Chạy: npm run test:messengerbot
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handle, PAYLOADS as P } from '../../src/bot/engine.js';
import { buildIndex, intentOf, langOf, parseItems } from '../../src/bot/parse.js';
import { nextDelivery, parseWhen, webSettings, zonedToDate } from '../../src/bot/time.js';
import { norm } from '../../src/bot/parse.js';
import { eventsOf, toMessage, verifySignature } from '../../src/bot/messenger.js';
import { DISHES } from '../../src/site/data/dishes.js';
import { fmtMins, fullSlots, nearestFree, slotsBetween, slotWarning } from '../../src/lib/deliverySlots.js';

let passed = 0;
let failed = 0;
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
  }
}

// Thực đơn mẫu (giá giả để test), id thật lấy từ website để ghép tên tiếng Anh
const idOf = (slug) => DISHES.find((d) => d.slug === slug)?.id ?? slug;
const MENU = [
  { id: idOf('banh-cuon'), name: 'Bánh cuốn', price: 15, portion: '1 kg', available: true },
  { id: idOf('banh-uot'), name: 'Bánh Ướt', price: 12, portion: '1 kg', available: true },
  { id: idOf('gio-lua'), name: 'Giò lụa', price: 18, portion: '500g', available: true },
  { id: idOf('cha-bo'), name: 'Chả bò', price: 20, portion: '500g', available: true },
  { id: idOf('cha-bi'), name: 'Chả bì', price: 17, portion: '500g', available: false },
  { id: 'tau-hu', name: 'Tàu hũ Singapore', price: 6, portion: '1 hộp', available: true },
  { id: 'gio-song', name: 'Giò sống & mọc', price: 16, portion: '500g', available: true },
];
const SHOP = { shopName: 'Wodo VN', shopAddress: '1 Test St, Wodonga VIC 3690', webOrdering: {} };
const byName = (n) => MENU.find((m) => m.name === n).id;
const index = buildIndex(MENU, DISHES);
const items = (text) => parseItems(text, index).items.map((i) => [MENU.find((m) => m.id === i.id).name, i.qty]);

// Thứ 4, 16/12/2026, 10:00 giờ Sydney (UTC+11)
const WED = new Date('2026-12-15T23:00:00Z');

console.log('Đọc món và số lượng');
await test('"2 bánh cuốn, 1 giò lụa"', () => assert.deepEqual(items('2 bánh cuốn, 1 giò lụa'), [['Bánh cuốn', 2], ['Giò lụa', 1]]));
await test('không dấu, không dấu phẩy: "2 banh cuon 1 gio lua"', () =>
  assert.deepEqual(items('2 banh cuon 1 gio lua'), [['Bánh cuốn', 2], ['Giò lụa', 1]]));
await test('"1kg rưỡi bánh ướt" = 1,5', () => assert.deepEqual(items('1kg rưỡi bánh ướt'), [['Bánh Ướt', 1.5]]));
await test('"1,5 kg bánh cuốn" = 1,5', () => assert.deepEqual(items('1,5 kg bánh cuốn'), [['Bánh cuốn', 1.5]]));
await test('"nửa ký bánh cuốn" = 0,5', () => assert.deepEqual(items('nửa ký bánh cuốn'), [['Bánh cuốn', 0.5]]));
await test('số sau tên: "cha bo x2"', () => assert.deepEqual(items('cha bo x2'), [['Chả bò', 2]]));
await test('không ghi số = 1: "cho mình giò sống và mọc"', () => assert.deepEqual(items('cho mình giò sống và mọc'), [['Giò sống & mọc', 1]]));
await test('tên tiếng Anh: "2 steamed rice rolls"', () => assert.deepEqual(items('2 steamed rice rolls'), [['Bánh cuốn', 2]]));
await test('"chả" một mình không đoán bừa', () => {
  const r = parseItems('2 chả', index);
  assert.equal(r.items.length, 0);
  assert.deepEqual(r.unknown, ['2 chả']);
});
await test('ý khách: dị ứng, gặp người, chốt đơn', () => {
  assert.equal(intentOf('món này có đậu phộng không'), 'allergy');
  assert.equal(intentOf('cho mình gặp nhân viên'), 'human');
  assert.equal(intentOf('xong rồi chốt đơn'), 'done');
  assert.equal(intentOf('ship về Albury bao nhiêu'), 'info'); // hỏi phí ship → gửi thông tin giao hàng
});
await test('ngôn ngữ', () => {
  assert.equal(langOf('hi, I would like to order please'), 'en');
  assert.equal(langOf('cho mình 2 bánh cuốn'), 'vi');
  assert.equal(langOf('cho minh 2 banh cuon'), 'vi');
});

console.log('Giờ giấc (giờ Sydney)');
await test('10h30 thứ 7 → 19/12 10:30', () => assert.deepEqual(parseWhen('thứ 7 10h30', WED, null, norm), { key: '2026-12-19', time: '10:30' }));
await test('"sat 9am"', () => assert.deepEqual(parseWhen('sat 9am', WED, null, norm), { key: '2026-12-19', time: '09:00' }));
await test('"20/12 2pm"', () => assert.deepEqual(parseWhen('20/12 2pm', WED, null, norm), { key: '2026-12-20', time: '14:00' }));
await test('"chủ nhật 9h"', () => assert.deepEqual(parseWhen('chủ nhật 9h', WED, null, norm), { key: '2026-12-20', time: '09:00' }));
await test('chỉ có giờ thì dùng ngày mặc định', () => assert.deepEqual(parseWhen('8h', WED, '2026-12-19', norm), { key: '2026-12-19', time: '08:00' }));
await test('đổi giờ địa phương sang UTC (mùa hè +11, mùa đông +10)', () => {
  assert.equal(zonedToDate('2026-12-19', '09:00').toISOString(), '2026-12-18T22:00:00.000Z');
  assert.equal(zonedToDate('2026-06-20', '09:00').toISOString(), '2026-06-19T23:00:00.000Z');
});
await test('buổi giao: trước giờ chốt tối thứ 6 → thứ 7 tuần này; sau giờ chốt → tuần sau', () => {
  const web = webSettings({});
  assert.equal(nextDelivery(WED, web).key, '2026-12-19');
  assert.equal(nextDelivery(new Date('2026-12-18T09:30:00Z'), web).key, '2026-12-26'); // thứ 6 20:30
  assert.equal(nextDelivery(WED, webSettings({ webOrdering: { closedDates: ['2026-12-19'] } })).key, '2026-12-26');
});

// Chạy một chuỗi tin như khách thật
async function chat(steps, { now = WED, shop = SHOP, menu = MENU, placeOrder, deliverySlots } = {}) {
  let state = null;
  const log = [];
  const calls = [];
  for (const s of steps) {
    const input = typeof s === 'string' ? (P[s] || s.startsWith('TIME:') || s.startsWith('SLOT:') ? { payload: P[s] ?? s } : { text: s }) : s;
    const r = await handle({
      state,
      input,
      shop,
      menu: menu.map((m) => ({ ...m })),
      dishes: DISHES,
      now,
      config: { siteUrl: 'https://www.wodovn.xyz/order' },
      deps: {
        deliverySlots: async (day) => (deliverySlots ? deliverySlots(day) : { slotMinutes: 15, max: 1, full: [] }),
        placeOrder: async (payload) => {
          calls.push(payload);
          return placeOrder ? placeOrder(payload) : { number: 57, subtotal: 30, fee: payload.type === 'delivery' ? 2 : 0, total: payload.type === 'delivery' ? 32 : 30 };
        },
      },
    });
    state = r.state;
    log.push(r.out);
  }
  return { state, log, calls, last: log.at(-1), all: log.flat().map((m) => m.text).join('\n---\n') };
}
const titles = (msgs) => msgs.flatMap((m) => (m.quick ?? []).map((q) => q.title ?? q.type));

console.log('Khung giờ ship (mỗi khung 15 phút một đơn giao)');
await test('chia khung trong giờ giao, khung cuối bắt đầu trước giờ kết thúc', () => {
  assert.deepEqual(slotsBetween('07:00', '08:00', 15).map(fmtMins), ['07:00', '07:15', '07:30', '07:45']);
  assert.deepEqual(slotsBetween('07:10', '08:00', 15).map(fmtMins), ['07:15', '07:30', '07:45']);
});
await test('đếm khung đầy: bỏ đơn huỷ, đơn đến lấy, đơn chưa hẹn giờ, đơn đang sửa', () => {
  const at = (hm) => new Date(`2026-12-19T${hm}:00+11:00`).toISOString();
  const orders = [
    { id: 'a', type: 'delivery', status: 'pending', deliverAt: at('07:00') },
    { id: 'b', type: 'delivery', status: 'cancelled', deliverAt: at('07:15') },
    { id: 'c', type: 'pickup', status: 'pending', deliverAt: at('07:30') },
    { id: 'd', type: 'delivery', status: 'pending', timeTbd: true, deliverAt: at('07:45') },
    { id: 'e', type: 'delivery', status: 'done', deliverAt: at('08:07') },
    { id: 'f', type: 'delivery', status: 'pending', deliverAt: at('08:20') },
    { id: 'g', type: 'delivery', status: 'pending', deliverAt: new Date('2026-12-26T07:00:00+11:00').toISOString() },
  ];
  const s = { minutes: 15, max: 1 };
  assert.deepEqual([...fullSlots(orders, '2026-12-19', s)].map(fmtMins).sort(), ['07:00', '08:00', '08:15']);
  assert.deepEqual([...fullSlots(orders, '2026-12-19', s, { excludeId: 'a' })].map(fmtMins).sort(), ['08:00', '08:15']);
  assert.deepEqual([...fullSlots(orders, '2026-12-19', { minutes: 15, max: 2 })], []);
});
await test('khung trống gần nhất: 7h đầy → 7h15 (cách đều thì lấy khung sau)', () => {
  const all = slotsBetween('07:00', '08:00', 15);
  assert.equal(fmtMins(nearestFree(420, all, new Set([420]))), '07:15');
  assert.equal(fmtMins(nearestFree(435, all, new Set([435]))), '07:30');
  assert.equal(nearestFree(420, all, new Set(all)), null);
  assert.equal(fmtMins(nearestFree(465, all, new Set([465, 450]))), '07:15');
});
await test('app quán: nhập tay vào khung đã có đơn → chỉ cảnh báo, gợi ý khung trống gần nhất', () => {
  const oldTz = process.env.TZ;
  process.env.TZ = 'Australia/Melbourne'; // máy của quán
  try {
    const at = (hm) => new Date(`2026-12-19T${hm}:00+11:00`).toISOString();
    const orders = [
      { id: 'a', number: 57, customer: { name: 'Lan' }, type: 'delivery', status: 'pending', deliverAt: at('07:00') },
      { id: 'b', number: 58, type: 'delivery', status: 'pending', deliverAt: at('07:15') },
    ];
    const web = { deliveryStart: '07:00', deliveryEnd: '09:00' };
    const w = slotWarning({ date: '2026-12-19', time: '07:05', orders, webOrdering: web });
    assert.equal(w.from, '07:00');
    assert.equal(w.to, '07:15');
    assert.deepEqual(w.holders.map((o) => o.number), [57]);
    assert.equal(w.next, '07:30');
    assert.equal(slotWarning({ date: '2026-12-19', time: '07:30', orders, webOrdering: web }), null);
    assert.equal(slotWarning({ date: '2026-12-19', time: '07:00', orders, webOrdering: web, excludeId: 'a' }), null, 'sửa chính đơn đó thì không báo');
  } finally {
    if (oldTz === undefined) delete process.env.TZ;
    else process.env.TZ = oldTz;
  }
});
await test('bot chỉ đưa giờ còn trống; khách gõ giờ đã có người → gợi ý khung gần nhất', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '12 High St, Wodonga', '8h', '8h15'], {
    deliverySlots: () => ({ slotMinutes: 15, max: 1, full: ['08:00'] }),
  });
  assert.equal(titles(c.log[3])[0], '8h15', 'không có nút 8h');
  assert.ok(!titles(c.log[3]).includes('8h'));
  assert.match(c.log[4][0].text, /Khung 8h có khách đặt rồi\. Giờ trống gần nhất là 8h15/);
  assert.equal(c.state.stage, 'name');
  assert.equal(c.state.deliverAt, '2026-12-18T21:15:00.000Z');
});
await test('khung vừa bị khách khác lấy lúc xác nhận → chọn lại giờ rồi gửi lại', async () => {
  let n = 0;
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '12 High St, Wodonga', 'SLOT:08:00', 'Lan', '0412000111', 'NOTE_NONE', 'CONFIRM', 'SLOT:08:15', 'CONFIRM'], {
    deliverySlots: () => ({ slotMinutes: 15, max: 1, full: n ? ['08:00'] : [] }),
    placeOrder: () => (n++ === 0 ? { error: 'slot_taken', next: '08:15' } : { number: 60, subtotal: 15, fee: 2, total: 17 }),
  });
  assert.match(c.log[8][0].text, /vừa có khách khác đặt trước\. Giờ trống gần nhất là 8h15/);
  assert.ok(!titles(c.log[8]).includes('8h'));
  assert.match(c.log[9][0].text, /Tổng/, 'đã có tên, SĐT nên về bước xác nhận');
  assert.equal(c.calls[1].deliverAt, '2026-12-18T21:15:00.000Z');
  assert.match(c.last[0].text, /#60/);
});
await test('buổi giao kín hết giờ → mời đổi sang đến lấy', async () => {
  const full = slotsBetween('08:00', '12:00', 15).map(fmtMins);
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '12 High St, Wodonga'], { deliverySlots: () => ({ slotMinutes: 15, max: 1, full }) });
  assert.match(c.last.at(-1).text, /kín hết giờ/);
  assert.equal(c.state.stage, 'type');
});
await test('không hỏi được máy chủ → vẫn đưa các giờ, máy chủ kiểm tra lúc tạo đơn', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '12 High St, Wodonga'], { deliverySlots: () => { throw new Error('mạng'); } });
  assert.equal(titles(c.last)[0], '8h');
  assert.equal(c.state.stage, 'slot');
});

console.log('Luồng đặt đơn');
await test('đến lấy thứ 7: từ chọn món tới tạo đơn', async () => {
  const c = await chat(['START', '2 bánh cuốn', 'DONE', 'TYPE_PICKUP', 'TIME:2026-12-19T09:00', 'Lan', '0412 345 678', 'NOTE_NONE', 'CONFIRM']);
  assert.match(c.log[1][0].text, /2 x Bánh cuốn – \$30\.00/);
  assert.ok(titles(c.log[3]).includes('9h'), 'có nút giờ 9h');
  assert.match(c.log[3][0].text, /Thứ 7 19\/12/);
  assert.ok(titles(c.log[5]).includes('phone'), 'có nút điền SĐT của Messenger');
  assert.match(c.log[7][0].text, /Tổng: \$30\.00/);
  assert.equal(c.calls.length, 1);
  const p = c.calls[0];
  assert.equal(p.type, 'pickup');
  assert.equal(p.deliverAt, '2026-12-18T22:00:00.000Z');
  assert.deepEqual(p.items, [{ id: byName('Bánh cuốn'), qty: 2 }]);
  assert.equal(p.name, 'Lan');
  assert.equal(p.phone, '0412 345 678');
  assert.equal(p.note, '[Messenger]');
  assert.equal(p.marketingConsent, false);
  assert.ok(p.clientKey && p.clientKey.length <= 64);
  assert.match(c.last[0].text, /#57/);
  assert.equal(c.state.stage, 'idle');
  assert.equal(c.state.cart.length, 0);
  assert.equal(c.state.savedPhone, '0412 345 678');
});

await test('giao hàng: báo buổi giao, kiểm tra khu, cộng phí ship', async () => {
  const c = await chat(['1 giò lụa, 1 chả bò', 'DONE', 'TYPE_DELIVERY', '12 High St, Wodonga', 'SLOT:08:15', 'Minh', '0400111222', 'gọi trước khi tới', 'CONFIRM']);
  assert.match(c.log[2][0].text, /Thứ 7 19\/12, từ 8h đến 12h.*20h Thứ 6 18\/12/);
  assert.match(c.log[3][0].text, /phí ship \$2\.00/);
  assert.match(c.log[3][1].text, /mấy giờ Thứ 7 19\/12\? Mỗi khung 15 phút/);
  assert.deepEqual(titles(c.log[3]).slice(0, 3), ['8h', '8h15', '8h30']);
  assert.match(c.log[7][0].text, /Phí ship: \$2\.00\nTổng: \$40\.00/);
  const p = c.calls[0];
  assert.equal(p.type, 'delivery');
  assert.equal(p.address, '12 High St, Wodonga');
  assert.equal(p.deliverAt, '2026-12-18T21:15:00.000Z');
  assert.equal(p.note, '[Messenger] gọi trước khi tới');
});

await test('địa chỉ ngoài vùng giao → mời đổi sang đến lấy', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '5 Smith St, Melbourne']);
  assert.match(c.last[0].text, /chưa nằm trong khu/);
  assert.ok(titles(c.last).includes('Đổi sang đến lấy'));
  assert.equal(c.state.stage, 'address');
});

await test('lấy ngày khác thứ 7 → ghi chú cho quán', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_PICKUP', 'TIME_OTHER', 'chủ nhật 9h', 'An', '0412000111', 'NOTE_NONE', 'CONFIRM']);
  assert.match(c.log[4][0].text, /thường cho lấy hàng vào thứ 7/);
  assert.equal(c.calls[0].note, '[Messenger] Khách muốn lấy Chủ nhật 20/12 lúc 9h (không phải thứ 7)');
});

await test('giờ quá sớm bị từ chối', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_PICKUP', 'TIME_OTHER', 'hôm nay 10h']);
  assert.match(c.last[0].text, /ít nhất 30 phút/);
});

await test('khách hỏi giá thì trả lời giá, không bỏ vào giỏ', async () => {
  const c = await chat(['bánh cuốn giá bao nhiêu?']);
  assert.match(c.last[0].text, /Bánh cuốn \(1 kg\): \$15\.00/);
  assert.equal(c.state.cart.length, 0);
});

await test('món đang hết', async () => {
  const c = await chat(['1 chả bì']);
  assert.match(c.last[0].text, /Chả bì đang hết/);
  assert.equal(c.state.cart.length, 0);
});

await test('nửa phần chỉ cho món bán theo ký', async () => {
  const c = await chat(['1,5 giò lụa']);
  assert.match(c.last[0].text, /số nguyên/);
});

await test('dị ứng → chuyển nhân viên, bot im lặng; bấm menu thì chạy lại', async () => {
  const c = await chat(['bánh cuốn có đậu phộng không', 'alo', 'MENU']);
  assert.match(c.log[0][0].text, /dị ứng/);
  assert.equal(c.log[1].length, 0, 'đang tạm dừng: không trả lời');
  assert.match(c.log[2][0].text, /Thực đơn tuần này/);
  assert.doesNotMatch(c.log[2][0].text, /Chả bì:/);
  assert.match(c.log[2][0].text, /Đang hết: Chả bì/);
});

await test('khách xin số tài khoản → bot không gửi số, báo quán tự gửi và chuyển cho quán', async () => {
  for (const q of ['cho chị xin số tài khoản nhé', 'stk quán là gì em', 'chuyển khoản vào đâu vậy', 'can I have your bank details?']) {
    const c = await chat([q, 'alo']);
    assert.match(c.log[0][0].text, /số tài khoản|account details/, q);
    assert.doesNotMatch(c.log[0][0].text, /\d{6,}/, 'không có dãy số nào');
    assert.equal(c.log[1].length, 0, 'đã chuyển cho quán: bot im lặng');
  }
  assert.equal(intentOf('trả tiền mặt hay chuyển khoản được'), 'info', 'hỏi cách trả tiền vẫn là thông tin thường');
});

await test('máy chủ báo quá giờ chốt → hỏi lại đến lấy / giao', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_DELIVERY', '3 Elm St Albury', 'SLOT:09:00', 'Hà', '0412999888', 'NOTE_NONE', 'CONFIRM'], {
    placeOrder: () => ({ error: 'cutoff' }),
  });
  assert.match(c.last[0].text, /quá giờ chốt/);
  assert.equal(c.state.stage, 'type');
  assert.equal(c.state.cart.length, 1, 'giữ giỏ hàng');
});

await test('bấm Xác nhận 2 lần → cùng clientKey (máy chủ không tạo đơn thứ 2)', async () => {
  let n = 0;
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_PICKUP', 'TIME:2026-12-19T10:00', 'Hà', '0412999888', 'NOTE_NONE', 'CONFIRM', 'CONFIRM'], {
    placeOrder: () => (n++ ? { error: 'busy' } : { error: 'busy' }),
  });
  assert.equal(c.calls.length, 2);
  assert.equal(c.calls[0].clientKey, c.calls[1].clientKey);
});

await test('tin trùng (Meta gửi lại) bị bỏ qua', async () => {
  const c = await chat([{ text: '1 giò lụa', mid: 'm1' }, { text: '1 giò lụa', mid: 'm1' }]);
  assert.equal(c.log[1].length, 0);
  assert.equal(c.state.cart[0].qty, 1);
});

await test('khách nói tiếng Anh → bot trả lời tiếng Anh', async () => {
  const c = await chat(['hi, I would like 2 banh cuon please', 'DONE']);
  assert.match(c.log[0][0].text, /Your cart/);
  assert.equal(c.last[0].text, 'Pickup or delivery?');
});

await test('đơn lần sau gợi ý tên, SĐT đã dùng', async () => {
  const c = await chat(['1 giò lụa', 'DONE', 'TYPE_PICKUP', 'TIME:2026-12-19T10:00', 'Lan', '0412345678', 'NOTE_NONE', 'CONFIRM', '1 chả bò', 'DONE', 'TYPE_PICKUP', 'TIME:2026-12-19T11:00', 'NAME_SAVED']);
  assert.ok(titles(c.log[11]).includes('Lan'));
  assert.ok(titles(c.last).includes('0412345678'));
});

await test('AI (nếu bật) chỉ được thêm món có trong thực đơn', async () => {
  const r = await handle({
    state: { stage: 'ordering', cart: [] },
    input: { text: 'cho 1 ký cuốn nha' },
    shop: SHOP,
    menu: MENU,
    now: WED,
    deps: { aiParse: async () => [{ id: byName('Bánh cuốn'), qty: 1 }, { id: 'mon-bia', qty: 3 }] },
  });
  assert.deepEqual(r.state.cart, [{ id: byName('Bánh cuốn'), qty: 1 }]);
});

console.log('Messenger & webhook');
await test('chữ ký Meta', () => {
  const body = '{"object":"page"}';
  const sig = 'sha256=' + createHmac('sha256', 's3cret').update(body).digest('hex');
  assert.equal(verifySignature(body, sig, 's3cret'), true);
  assert.equal(verifySignature(body, sig, 'khac'), false);
  assert.equal(verifySignature(body, undefined, 's3cret'), false);
});
await test('đọc sự kiện: tin khách, nút, SĐT, nhân viên trả lời tay, tin của chính bot', () => {
  const body = {
    object: 'page',
    entry: [
      {
        messaging: [
          { sender: { id: 'u1' }, timestamp: 1, message: { mid: 'a', text: '2 bánh cuốn' } },
          { sender: { id: 'u1' }, timestamp: 2, message: { mid: 'b', text: 'Xong, chốt đơn', quick_reply: { payload: 'DONE' } } },
          { sender: { id: 'u1' }, timestamp: 3, message: { mid: 'c', text: '+61412345678', quick_reply: { payload: '+61412345678' } } },
          { sender: { id: 'page' }, recipient: { id: 'u1' }, timestamp: 4, message: { is_echo: true, app_id: 263902037430900, text: 'chào bạn' } },
          { sender: { id: 'page' }, recipient: { id: 'u1' }, timestamp: 5, message: { is_echo: true, app_id: 111, metadata: 'bot', text: 'x' } },
          { sender: { id: 'u1' }, timestamp: 6, postback: { payload: 'START', mid: 'd' } },
        ],
      },
    ],
  };
  const jobs = eventsOf(body, '111');
  assert.deepEqual(
    jobs.map((j) => [j.kind, j.input?.text ?? null, j.input?.payload ?? null]),
    [
      ['input', '2 bánh cuốn', null],
      ['input', 'Xong, chốt đơn', 'DONE'],
      ['input', '+61412345678', null],
      ['human', null, null],
      ['input', '', 'START'],
    ],
  );
});
await test('tin gửi đi: nút tối đa 20 ký tự, có nút SĐT', () => {
  const m = toMessage({ text: 'x', quick: [{ title: 'Một cái tên rất rất dài quá', payload: 'A' }, { type: 'phone' }] });
  assert.equal(m.quick_replies[0].title.length, 20);
  assert.equal(m.quick_replies[1].content_type, 'user_phone_number');
  assert.equal(m.metadata, 'bot');
});

await test('webhook: Meta kiểm tra verify token; tin không có chữ ký bị từ chối', async () => {
  process.env.META_VERIFY_TOKEN = 'tok';
  process.env.META_APP_SECRET = 'sec';
  const { default: handler } = await import('../../api/messenger.js');
  const res = () => {
    const r = { code: 0, body: '' };
    r.status = (c) => ((r.code = c), r);
    r.send = (b) => ((r.body = b), r);
    return r;
  };
  const ok = res();
  await handler({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'tok', 'hub.challenge': '42' } }, ok);
  assert.deepEqual([ok.code, ok.body], [200, '42']);
  const bad = res();
  await handler({ method: 'GET', query: { 'hub.mode': 'subscribe', 'hub.verify_token': 'sai', 'hub.challenge': '42' } }, bad);
  assert.equal(bad.code, 403);
  const body = '{"object":"page","entry":[]}';
  const post = (sig) => ({ method: 'POST', headers: { 'x-hub-signature-256': sig }, async *[Symbol.asyncIterator]() { yield Buffer.from(body); } });
  const r1 = res();
  await handler(post('sha256=00'), r1);
  assert.equal(r1.code, 401);
  const r2 = res();
  await handler(post('sha256=' + createHmac('sha256', 'sec').update(body).digest('hex')), r2);
  assert.equal(r2.code, 200, 'chữ ký đúng → 200 (thiếu token thì không trả lời khách)');
});

console.log(`\nKẾT QUẢ: ${passed} đạt, ${failed} lỗi`);
if (failed) process.exit(1);
