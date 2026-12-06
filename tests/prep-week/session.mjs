// Test phiếu làm hàng GOM THEO TUẦN (lib/prep): tuần Thứ 2–Chủ nhật chứa ngày bán Thứ 7,
// đơn đến lấy giữa tuần gom chung, chỉ tính đơn pending, đơn trễ gộp vào tuần này.
// Mốc "bây giờ": Thứ 2 30/11/2026 20:50 — đúng tuần bán Thứ 7 05/12 trong ảnh Paul gửi.
// Chạy qua run.mjs (npm run test:prepweek).
process.env.TZ = 'Australia/Melbourne';

import fs from 'node:fs';
import path from 'node:path';
import { prepDelta, prepSheet, prepWeeks, weekKeyOf, weekLabel, withPrintMark } from '../../src/lib/prep.js';

let failures = 0;
const check = (label, cond) => {
  console.log(`${cond ? 'ok' : 'FAIL'} - ${label}`);
  if (!cond) failures += 1;
};

const at = (m, d, h = 9, min = 0) => new Date(2026, m - 1, d, h, min).toISOString();
const NOW = new Date(2026, 10, 30, 20, 50);
let seq = 0;
const mk = (extra = {}) => ({
  id: `o${++seq}`,
  status: 'pending',
  type: 'pickup',
  customer: { name: 'Khách', phone: '', address: '' },
  items: [],
  createdAt: at(11, 30, 8),
  deliverAt: at(11, 30, 10),
  ...extra,
});

// ---------- Ranh giới tuần ----------
check('Tuần: Thứ 2 30/11 → khoá 2026-11-30', weekKeyOf(new Date(2026, 10, 30)) === '2026-11-30');
check('Tuần: Thứ 7 05/12 → khoá 2026-11-30', weekKeyOf(new Date(2026, 11, 5)) === '2026-11-30');
check('Tuần: Chủ nhật 06/12 vẫn thuộc tuần bán 05/12', weekKeyOf(new Date(2026, 11, 6)) === '2026-11-30');
check('Tuần: Thứ 2 07/12 → khoá tuần mới 2026-12-07', weekKeyOf(new Date(2026, 11, 7)) === '2026-12-07');
check('Tuần: Chủ nhật 29/11 thuộc tuần trước (khoá 2026-11-23)', weekKeyOf(new Date(2026, 10, 29)) === '2026-11-23');
check('Nhãn tuần: 2026-11-30 → "Thứ 7 05/12"', weekLabel('2026-11-30') === 'Thứ 7 05/12');
check('Nhãn tuần: 2026-12-07 → "Thứ 7 12/12"', weekLabel('2026-12-07') === 'Thứ 7 12/12');

// ---------- Tình huống thật trong ảnh Paul (30/11): 3 đơn đến lấy hôm nay + 6 đơn Thứ 7 ----------
const monOrders = [
  mk({ deliverAt: at(11, 30, 11, 56), items: [{ name: 'Chả Bì', qty: 1 }, { name: 'Chả Chiên', qty: 1 }] }),
  mk({ deliverAt: at(11, 30, 18, 1), items: [{ name: 'Bánh cuốn', qty: 1 }, { name: 'Chả Bì', qty: 1 }, { name: 'Chả Chiên', qty: 1 }] }),
  mk({ deliverAt: at(11, 30, 18, 4), items: [{ name: 'Bánh cuốn', qty: 10 }, { name: 'Giò Lụa', qty: 2 }, { name: 'Chả Bì', qty: 2 }, { name: 'Chả Chiên', qty: 1 }] }),
];
const satOrders = [
  ...Array.from({ length: 5 }, () => mk({ type: 'delivery', deliverAt: at(12, 5, 8), items: [{ name: 'Bánh cuốn', qty: 2 }] })),
  mk({ type: 'delivery', deliverAt: at(12, 5, 9), items: [{ name: 'Bánh cuốn', qty: 2 }, { name: 'Giò Lụa', qty: 3 }] }),
];
const base = [...monOrders, ...satOrders];

const weeks = prepWeeks(base, NOW);
check('Gom tuần: 3 đơn Thứ 2 + 6 đơn Thứ 7 = ĐÚNG 1 tuần', weeks.length === 1 && weeks[0].key === '2026-11-30');
check('Gom tuần: tab tuần hiện 9 đơn chờ, nhãn "Thứ 7 05/12"', weeks[0].pending === 9 && weeks[0].label === 'Thứ 7 05/12');

const sheet = prepSheet(base, '2026-11-30', NOW);
const qtyOf = (s, name) => s.items.find((i) => i.name === name)?.qty ?? 0;
check('Tổng tuần: Bánh cuốn 23 (11 Thứ 2 + 12 Thứ 7)', qtyOf(sheet, 'Bánh cuốn') === 23);
check('Tổng tuần: Giò Lụa 5 · Chả Bì 4 · Chả Chiên 3', qtyOf(sheet, 'Giò Lụa') === 5 && qtyOf(sheet, 'Chả Bì') === 4 && qtyOf(sheet, 'Chả Chiên') === 3);
check('Tổng tuần: 35 phần · 9 đơn chờ · 3 đến lấy · 6 giao', sheet.portions === 35 && sheet.pendingCount === 9 && sheet.pickup === 3 && sheet.delivery === 6);
check('Tổng tuần: món xếp theo số lượng giảm dần', sheet.items.map((i) => i.name).join('|') === 'Bánh cuốn|Giò Lụa|Chả Bì|Chả Chiên');

// ---------- Trạng thái đơn ----------
const withDone = [...base, mk({ status: 'done', type: 'delivery', deliverAt: at(12, 5, 8), items: [{ name: 'Bánh cuốn', qty: 4 }] })];
const sheetDone = prepSheet(withDone, '2026-11-30', NOW);
check('Đơn done: KHÔNG cộng vào tổng làm (Bánh cuốn vẫn 23), doneCount = 1', qtyOf(sheetDone, 'Bánh cuốn') === 23 && sheetDone.doneCount === 1);

const withCancelled = [...base, mk({ status: 'cancelled', deliverAt: at(12, 5, 8), items: [{ name: 'Bánh cuốn', qty: 9 }] })];
check('Đơn huỷ: bỏ qua hẳn (vẫn 1 tuần, 9 chờ, Bánh cuốn 23)', prepWeeks(withCancelled, NOW)[0].pending === 9 && qtyOf(prepSheet(withCancelled, '2026-11-30', NOW), 'Bánh cuốn') === 23);

const overdue = mk({ deliverAt: at(11, 28, 8), items: [{ name: 'Bánh cuốn', qty: 5 }] });
const weeksOverdue = prepWeeks([...base, overdue], NOW);
check('Đơn trễ tuần trước (pending): gộp vào tuần này — vẫn 1 tuần, 10 chờ', weeksOverdue.length === 1 && weeksOverdue[0].pending === 10);
check('Đơn trễ: cộng vào tổng tuần này (Bánh cuốn 28)', qtyOf(prepSheet([...base, overdue], '2026-11-30', NOW), 'Bánh cuốn') === 28);

const sunday = mk({ deliverAt: at(12, 6, 10), items: [{ name: 'Bánh cuốn', qty: 1 }] });
check('Đơn Chủ nhật 06/12: thuộc tuần bán 05/12 (Bánh cuốn 24)', qtyOf(prepSheet([...base, sunday], '2026-11-30', NOW), 'Bánh cuốn') === 24);

const noTime = mk({ deliverAt: null, createdAt: at(12, 2, 9), items: [{ name: 'Giò Lụa', qty: 1 }] });
check('Đơn chưa có giờ giao: xếp tuần theo ngày tạo (Giò Lụa 6)', qtyOf(prepSheet([...base, noTime], '2026-11-30', NOW), 'Giò Lụa') === 6);

// ---------- Tuần sau tách riêng ----------
const future = mk({ type: 'delivery', deliverAt: at(12, 12, 8), items: [{ name: 'Bánh cuốn', qty: 7 }] });
const weeks2 = prepWeeks([...base, future], NOW);
check('Đơn tuần sau: thành tab tuần riêng "Thứ 7 12/12"', weeks2.length === 2 && weeks2[1].key === '2026-12-07' && weeks2[1].label === 'Thứ 7 12/12' && weeks2[1].pending === 1);
check('Phiếu tuần sau: chỉ có món của tuần sau (Bánh cuốn 7, 1 đơn)', qtyOf(prepSheet([...base, future], '2026-12-07', NOW), 'Bánh cuốn') === 7 && prepSheet([...base, future], '2026-12-07', NOW).pendingCount === 1);

// ---------- Ghi chú món vẫn gộp như cũ ----------
const noted = [mk({ items: [{ name: 'Bánh cuốn', qty: 2, note: 'ít cay' }, { name: 'Bánh cuốn', qty: 1 }] })];
const sheetNote = prepSheet(noted, '2026-11-30', NOW);
check('Ghi chú món: tổng 3 phần, ghi chú "ít cay" 2 phần', qtyOf(sheetNote, 'Bánh cuốn') === 3 && sheetNote.items[0].notes.length === 1 && sheetNote.items[0].notes[0].note === 'ít cay' && sheetNote.items[0].notes[0].qty === 2);

// ---------- D-e (PR 3): gộp theo dishKey + chỉ tính đơn ĐÃ XÁC NHẬN ----------
// Cùng món ghi khác hậu tố trọng lượng ("Giò Lụa 500g" vs "Giò Lụa") phải gộp
// MỘT dòng như Báo cáo, không tách 2 dòng theo tên thô như trước.
const variants = [
  mk({ deliverAt: at(12, 5, 8), items: [{ name: 'Giò Lụa 500g', qty: 2 }] }),
  mk({ deliverAt: at(12, 5, 9), items: [{ name: 'Giò Lụa', qty: 3 }] }),
];
const sheetVariants = prepSheet(variants, '2026-11-30', NOW);
check('D-e: "Giò Lụa 500g" + "Giò Lụa" gộp 1 dòng dishKey, tổng 5', sheetVariants.items.length === 1 && sheetVariants.items[0].qty === 5 && sheetVariants.items[0].key === 'gio lua');
check('D-e: tên hiển thị của nhóm = biến thể bán nhiều nhất ("Giò Lụa")', sheetVariants.items[0].name === 'Giò Lụa');

// Đơn web chưa xác nhận (pending, không confirmedAt) KHÔNG vào tổng món,
// đếm riêng ở unconfirmedCount; đơn web đã xác nhận và đơn tay vẫn tính.
const unconfirmedWeb = mk({ source: 'web', deliverAt: at(12, 5, 8), items: [{ name: 'Bánh cuốn', qty: 9 }] });
const confirmedWeb = mk({ source: 'web', confirmedAt: at(11, 30, 9), deliverAt: at(12, 5, 8), items: [{ name: 'Bánh cuốn', qty: 2 }] });
const sheetConf = prepSheet([...base, unconfirmedWeb, confirmedWeb], '2026-11-30', NOW);
check('D-e: đơn web chưa xác nhận không cộng món (Bánh cuốn 23 + 2 đã xác nhận = 25, không phải 34)', qtyOf(sheetConf, 'Bánh cuốn') === 25);
check('D-e: unconfirmedCount = 1, pendingCount chỉ đếm đơn đã xác nhận (9 + 1 = 10)', sheetConf.unconfirmedCount === 1 && sheetConf.pendingCount === 10);
check('D-e: PrepPage hiện dòng "+N chờ xác nhận"', fs.readFileSync(path.join(process.cwd(), 'src/pages/PrepPage.jsx'), 'utf8').includes('chờ xác nhận'));

// ---------- Danh sách thêm (mốc in) ----------
const markItems = { 'Bánh cuốn': 23, 'Giò Lụa': 5 };
const grown = [
  { name: 'Bánh cuốn', qty: 25 },
  { name: 'Giò Lụa', qty: 5 },
  { name: 'Chả Bì', qty: 2 },
];
check('Danh sách thêm: chỉ phần tăng (+2 Bánh cuốn, +2 Chả Bì mới), giữ thứ tự phiếu',
  JSON.stringify(prepDelta(grown, markItems)) === JSON.stringify([{ name: 'Bánh cuốn', add: 2 }, { name: 'Chả Bì', add: 2 }]));
check('Danh sách thêm: tổng giảm (đơn huỷ sau khi in) → không hiện gì', prepDelta([{ name: 'Bánh cuốn', qty: 20 }], markItems).length === 0);
check('Danh sách thêm: chưa in lần nào (không mốc) → không hiện', prepDelta(grown, null).length === 0 && prepDelta(grown, undefined).length === 0);

const oldMarks = {
  '2026-11-23': { items: { 'Bánh cuốn': 10 }, printedAt: '2026-11-27T10:00:00.000Z' },
  '2026-12-07': { items: { 'Bánh cuốn': 7 }, printedAt: '2026-11-30T09:00:00.000Z' },
};
const newMarks = withPrintMark(oldMarks, '2026-11-30', sheet.items, '2026-12-04T10:00:00.000Z', '2026-11-30');
check('Mốc in: ghi mốc tuần này với tổng đúng (Bánh cuốn 23)', newMarks['2026-11-30']?.items['Bánh cuốn'] === 23 && newMarks['2026-11-30']?.printedAt === '2026-12-04T10:00:00.000Z');
check('Mốc in: bỏ mốc tuần cũ hơn tuần hiện tại, giữ mốc tuần sau đã in trước', !('2026-11-23' in newMarks) && '2026-12-07' in newMarks);
check('Mốc in: không sửa object gốc', !('2026-11-30' in oldMarks));
check('Mốc in → Danh sách thêm khớp tình huống thật: in 23 Bánh cuốn, thêm đơn +2 → hiện +2',
  JSON.stringify(prepDelta([{ name: 'Bánh cuốn', qty: 25 }], newMarks['2026-11-30'].items)) === JSON.stringify([{ name: 'Bánh cuốn', add: 2 }]));

// ---------- Khoá nguồn: phiếu không còn mục Đơn theo giờ ----------
const read = (p) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
check('Nguồn: PrepPage dùng prepWeeks + nhãn "Tuần bán"', read('src/pages/PrepPage.jsx').includes('prepWeeks') && read('src/pages/PrepPage.jsx').includes('Tuần bán'));
check('Nguồn: PrepPage KHÔNG còn mục "Đơn theo giờ"', !read('src/pages/PrepPage.jsx').includes('Đơn theo giờ'));
check('Nguồn: bản in (escposImage) KHÔNG còn mục "Đơn theo giờ"', !read('src/lib/escposImage.js').includes('Đơn theo giờ'));
check('Nguồn: prep.js dùng startOfWeek chung của app', read('src/lib/prep.js').includes("from './stats.js'"));
check('Nguồn: PrepPage có mục "Danh sách thêm" + lưu mốc qua withPrintMark', read('src/pages/PrepPage.jsx').includes('Danh sách thêm') && read('src/pages/PrepPage.jsx').includes('withPrintMark'));
check('Nguồn: useSettings giữ khoá prepPrintMarks trong SHOP_KEYS (mốc in đồng bộ mọi máy)', read('src/hooks/useSettings.js').includes("'prepPrintMarks'"));
check('Nguồn: bản in có mục DANH SÁCH THÊM khi có phần tăng', read('src/lib/escposImage.js').includes('DANH SÁCH THÊM'));

console.log(failures ? `\n${failures} FAIL` : '\nTẤT CẢ PASS');
process.exit(failures ? 1 : 0);
