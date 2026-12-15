// Chạy test: khoá cấu hình cache ảnh món trong vite.config.js (chỉ đọc file, không cần bundle).
// Chạy: npm run test:swcache
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
try {
  execFileSync(process.execPath, [path.join(here, 'session.mjs')], { stdio: 'inherit' });
} catch (e) {
  console.log(`\nKẾT QUẢ: TEST THẤT BẠI (exit ${e.status})`);
  process.exit(1);
}
