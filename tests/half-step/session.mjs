// Test bước 0,5 kg cho Bánh cuốn + Bánh ướt — Paul, 3/12/2026: khách hay đặt
// 0,5 kg hoặc 1,5 kg, trước đây nút +/- chỉ đi bước 1 nên không ghi được.
// Phạm vi: form nhận đơn trong app + website đặt món + hàm place_web_order
// phía máy chủ (sql/web_order_dedupe.sql nhận qty theo bước 0,5). Quy tắc
// dùng chung ở src/lib/qtyStep.js. Kiểm hàm thật, bản render của form app
// (dòng gợi ý "đặt được 0,5 kg" chỉ hiện ở hai món đó) và khoá nguồn các nút.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToString } from 'react-dom/server';
import NewOrderSheet, { qtyStepOf } from '../../src/components/NewOrderSheet.jsx';
import { qtyStepForName } from '../../src/lib/qtyStep.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); }
  else { fail += 1; console.log(`  ✗ ${name}`); }
};

// --- qtyStepOf: đúng hai món được bước 0,5 ---
check('Bánh cuốn → bước 0,5', qtyStepOf({ name: 'Bánh cuốn' }) === 0.5);
check('Bánh Ướt → bước 0,5', qtyStepOf({ name: 'Bánh Ướt' }) === 0.5);
check('Tên kèm định lượng "Bánh cuốn 1kg" → vẫn 0,5', qtyStepOf({ name: 'Bánh cuốn 1kg' }) === 0.5);
check('Giò Lụa → bước 1', qtyStepOf({ name: 'Giò Lụa' }) === 1);
check('Bánh Chưng (bánh nguyên cái, cũng 1kg) → bước 1', qtyStepOf({ name: 'Bánh Chưng' }) === 1);
check('Bánh Tét Chuối → bước 1', qtyStepOf({ name: 'Bánh Tét Chuối' }) === 1);
check('Món rỗng/không tên → bước 1', qtyStepOf(null) === 1 && qtyStepOf({}) === 1);

// Cộng trừ theo bước 0,5 từ 0: ra đúng các mức khách hay đặt, không số lẻ float
let q = 0;
const bam = (d) => { q = Math.max(0, q + d); };
bam(0.5); check('Bấm + 1 lần = 0,5 kg', q === 0.5);
bam(0.5); check('Bấm + 2 lần = 1 kg', q === 1);
bam(0.5); check('Bấm + 3 lần = 1,5 kg', q === 1.5);
bam(-0.5); bam(-0.5); bam(-0.5); check('Bấm − 3 lần về 0 (bỏ món)', q === 0);

// --- Render: gợi ý nửa ký chỉ hiện ở Bánh cuốn + Bánh Ướt ---
const menu = [
  { id: 'm1', name: 'Bánh cuốn', price: 16, portion: '1 kg', available: true },
  { id: 'm2', name: 'Bánh Ướt', price: 15, portion: '1kg', available: true },
  { id: 'm3', name: 'Giò Lụa', price: 13, portion: '500g', available: true },
];
const html = renderToString(React.createElement(NewOrderSheet, { type: 'pickup', menu, customers: [], orders: [], onSubmit: () => {}, onClose: () => {} }))
  .replace(/<!-- -->/g, '')
  .replace(/&amp;/g, '&');
check('Gợi ý "đặt được 0,5 kg" hiện đúng 2 lần (cuốn + ướt)', (html.match(/đặt được 0,5 kg/g) ?? []).length === 2);
check('Dòng giá Bánh cuốn hiện "/ 1 kg"', html.includes('/ 1 kg'));
check('Dòng giá Bánh Ướt hiện "/ 1kg"', html.includes('/ 1kg'));

// --- Khoá nguồn ---
const src = readFileSync(path.join(process.cwd(), 'src/components/NewOrderSheet.jsx'), 'utf8');
check('Nút − đi theo −qtyStepOf(m)', src.includes('change(m.id, -qtyStepOf(m))'));
check('Nút + đi theo +qtyStepOf(m)', src.includes('change(m.id, qtyStepOf(m))'));
check('change() vẫn chặn âm bằng Math.max(0, ...)', src.includes('Math.max(0, (q[id] ?? 0) + delta)'));
check('Ô số lượng đủ rộng cho "0.5"/"1.5" (w-10)', src.includes('w-10 text-center text-lg font-bold'));
check('Form app dùng quy tắc chung lib/qtyStep (không định nghĩa riêng)', src.includes("from '../lib/qtyStep'") && !src.includes('HALF_STEP_KEYS'));

// --- Quy tắc chung theo tên món (website dùng trực tiếp) ---
check('qtyStepForName("Bánh cuốn") = 0,5', qtyStepForName('Bánh cuốn') === 0.5);
check('qtyStepForName("Bánh Ướt") = 0,5', qtyStepForName('Bánh Ướt') === 0.5);
check('qtyStepForName("Giò Lụa") = 1', qtyStepForName('Giò Lụa') === 1);
check('qtyStepForName(rỗng) = 1', qtyStepForName('') === 1 && qtyStepForName(undefined) === 1);

// --- Website: nút chọn số lượng ở thẻ món/trang món + trang thanh toán ---
const uiSrc = readFileSync(path.join(process.cwd(), 'src/site/ui.jsx'), 'utf8');
check('QtyControl tính step theo tên món', uiSrc.includes('qtyStepForName(dish.name)'));
check('QtyControl: thêm lần đầu = 1 bước (0,5 với món nửa ký)', uiSrc.includes('setQty(dish.id, step)'));
check('QtyControl: −/+ đi theo step', uiSrc.includes('setQty(dish.id, qty - step)') && uiSrc.includes('setQty(dish.id, qty + step)'));
const coSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Checkout.jsx'), 'utf8');
check('Checkout Stepper có step mặc định 1', coSrc.includes('step = 1'));
check('Checkout Stepper −/+ đi theo step', coSrc.includes('onChange(qty - step)') && coSrc.includes('onChange(qty + step)'));
check('Checkout truyền step theo món vào Stepper', coSrc.includes('step={qtyStepForName(m.name)}'));
check('Nút gợi ý thêm món ở Checkout cộng theo step', coSrc.includes('setCartQty(m.id, qtyStepForName(m.name))'));
const dishSrc = readFileSync(path.join(process.cwd(), 'src/site/pages/Dish.jsx'), 'utf8');
check('Trang món hiện chú thích nửa ký (t.halfKg) cho món bước 0,5', dishSrc.includes('t.halfKg') && dishSrc.includes('qtyStepForName(dish.name)'));
const textSrc = readFileSync(path.join(process.cwd(), 'src/site/text.js'), 'utf8');
check('text.js có halfKg cho cả Anh + Việt', (textSrc.match(/halfKg:/g) ?? []).length === 2);

// --- Máy chủ: place_web_order nhận qty bước 0,5 ---
const sql = readFileSync(path.join(process.cwd(), 'sql/web_order_dedupe.sql'), 'utf8');
check('SQL khai báo qty numeric', sql.includes('qty numeric;'));
check('SQL đọc qty theo ::numeric', sql.includes("(it ->> 'qty')::numeric"));
check('SQL không còn ép qty về ::int', !sql.includes("(i ->> 'qty')::int") && !sql.includes("(it ->> 'qty')::int"));
check('SQL chỉ nhận qty theo bước 0,5 (trunc(qty * 2))', sql.includes('qty * 2 <> trunc(qty * 2)') && sql.includes('qty < 0.5'));

console.log(`\nhalf-step: ${pass} đạt, ${fail} trượt`);
console.log(fail ? 'CÓ TEST TRƯỢT' : 'TẤT CẢ PASS');
process.exit(fail ? 1 : 0);
