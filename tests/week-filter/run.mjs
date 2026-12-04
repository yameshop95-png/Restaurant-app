// Chạy test lọc theo tuần ở Chờ xử lý / Chờ nấu.
// Đóng gói session bằng esbuild rồi chạy trong process riêng với TZ cố định
// (Australia/Melbourne) vì các mốc tuần/ngày tính theo giờ máy.
// Chạy: npm run test:weekfilter
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'insights-test-'));
try {
  execFileSync(process.execPath, [path.join(here, 'build.mjs'), buildDir], { stdio: 'inherit' });
  execFileSync(process.execPath, [path.join(buildDir, 'session.cjs')], {
    stdio: 'inherit',
    env: { ...process.env, TZ: 'Australia/Melbourne' },
  });
} catch (e) {
  console.log(`\nKẾT QUẢ: TEST THẤT BẠI (exit ${e.status})`);
  process.exit(1);
} finally {
  fs.rmSync(buildDir, { recursive: true, force: true });
}
