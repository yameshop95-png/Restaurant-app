// Chạy test PR 1 (issue #113): tín hiệu dẫn đúng đơn — audit toàn app 06/12 mục A1+B1, A2+B2, A3, A10+C4, D-a, D-b.
// Đóng gói session bằng esbuild rồi chạy trong process riêng, giống mẫu tests/legacy-order.
// Chạy: npm run test:signal
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-test-'));
try {
  execFileSync(process.execPath, [path.join(here, 'build.mjs'), buildDir], { stdio: 'inherit' });
  execFileSync(process.execPath, [path.join(buildDir, 'session.cjs')], { stdio: 'inherit' });
} catch (e) {
  console.log(`\nKẾT QUẢ: TEST THẤT BẠI (exit ${e.status})`);
  process.exit(1);
} finally {
  fs.rmSync(buildDir, { recursive: true, force: true });
}
