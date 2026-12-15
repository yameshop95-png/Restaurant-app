// Test: bộ nhớ đệm ảnh nhỏ món (service worker) không được giữ ảnh cũ.
// Lỗi gốc (Paul báo 15/12/2026): app lưu thumb món bằng CacheFirst 90 ngày — thay ảnh
// lạp xưởng trên web hôm 11/12 mà app vẫn hiện ảnh cũ vì trùng tên file, điện thoại
// không tải lại. Khoá: rule /site/thumbs/ phải là StaleWhileRevalidate + cache 'thumbs-v2'.
import fs from 'node:fs';
import path from 'node:path';

let failures = 0;
const check = (label, cond) => {
  if (cond) console.log('  ✓', label);
  else { failures += 1; console.log('  ✗', label); }
};

const cfg = fs.readFileSync(path.join(process.cwd(), 'vite.config.js'), 'utf8');
const start = cfg.indexOf('site\\/thumbs');
const end = cfg.indexOf('fonts', start);
const thumbsBlock = start >= 0 && end > start ? cfg.slice(start, end) : '';

check('vite.config.js có rule cho /site/thumbs/', thumbsBlock.length > 0);
check("rule thumbs dùng StaleWhileRevalidate", thumbsBlock.includes("handler: 'StaleWhileRevalidate'"));
check('rule thumbs KHÔNG còn CacheFirst', !thumbsBlock.includes('CacheFirst'));
check("rule thumbs dùng cache 'thumbs-v2'", thumbsBlock.includes("cacheName: 'thumbs-v2'"));
const fontsBlock = end >= 0 ? cfg.slice(end, end + 400) : '';
check('rule font vẫn CacheFirst (không đổi lan)', fontsBlock.includes("handler: 'CacheFirst'"));

console.log(failures === 0 ? '\nKẾT QUẢ: 5 đạt, 0 trượt' : `\nKẾT QUẢ: ${failures} trượt`);
process.exit(failures === 0 ? 0 : 1);
