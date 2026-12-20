// iOS: bàn phím đóng mà thanh menu dưới kẹt giữa màn hình (Paul 20/12/2026).
// Kiểm tra attachKeyboardFix nhích màn hình đúng lúc bàn phím đóng, không nhích khi đang gõ.
// Chạy: npm run test:keyboardfix
import { attachKeyboardFix } from '../../src/hooks/useKeyboardViewportFix.js';

let pass = 0;
let fail = 0;
const check = (name, ok) => {
  if (ok) { pass += 1; console.log(`  ✓ ${name}`); } else { fail += 1; console.log(`  ✗ ${name}`); }
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const target = () => {
  const map = {};
  return {
    on: map,
    addEventListener: (t, f) => { map[t] = f; },
    removeEventListener: (t) => { delete map[t]; },
  };
};
const makeWin = () => {
  const w = target();
  w.innerHeight = 900;
  w.visualViewport = Object.assign(target(), { height: 900 });
  w.document = { activeElement: { tagName: 'BODY' } };
  w.scrolls = [];
  w.scrollX = 0;
  w.scrollY = 84;
  w.scrollTo = (x, y) => w.scrolls.push(y);
  return w;
};
const input = { tagName: 'INPUT' };

{
  const w = makeWin();
  const off = attachKeyboardFix(w, 10);
  w.visualViewport.height = 560; w.visualViewport.on.resize();
  w.visualViewport.height = 900; w.visualViewport.on.resize();
  await wait(30);
  check('bàn phím mở rồi đóng → nhích 1px rồi về đúng vị trí cũ', w.scrolls.join(',') === '85,84');
  off();
  check('gỡ bộ theo dõi', !w.on.focusout && !w.visualViewport.on.resize);
}
{
  const w = makeWin();
  attachKeyboardFix(w, 10);
  w.visualViewport.height = 900; w.visualViewport.on.resize();
  await wait(30);
  check('màn hình đổi cỡ mà chưa từng mở bàn phím → không nhích', w.scrolls.length === 0);
}
{
  const w = makeWin();
  attachKeyboardFix(w, 10);
  w.on.focusout({ target: input });
  await wait(30);
  check('rời ô nhập → nhích', w.scrolls.join(',') === '85,84');
}
{
  const w = makeWin();
  attachKeyboardFix(w, 10);
  w.on.focusout({ target: input });
  w.document.activeElement = { tagName: 'TEXTAREA' }; // chuyển sang ô nhập khác, bàn phím vẫn mở
  await wait(30);
  check('chuyển sang ô nhập khác → không nhích', w.scrolls.length === 0);
}
{
  const w = makeWin();
  attachKeyboardFix(w, 10);
  w.on.focusout({ target: { tagName: 'BUTTON' } });
  await wait(30);
  check('rời nút bấm (không phải ô nhập) → không nhích', w.scrolls.length === 0);
}
{
  const w = makeWin();
  delete w.visualViewport;
  const off = attachKeyboardFix(w, 10);
  w.on.focusout({ target: input });
  await wait(30);
  off();
  check('máy không có visualViewport vẫn chạy', w.scrolls.join(',') === '85,84');
}

console.log(`\n${pass} đạt, ${fail} lỗi`);
if (fail) process.exit(1);
