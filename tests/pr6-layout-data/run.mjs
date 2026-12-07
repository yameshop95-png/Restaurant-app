// Chạy test PR 6 (issue #113): bố cục + dữ liệu — C1, C2, C3, C5, C6, D-d, D-g, D-j, E4 + 2 nit PR 4.
// Đóng gói session bằng esbuild rồi chạy trong process riêng, giống mẫu tests/legacy-order.
// Chạy: npm run test:signal
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pr6-test-'));
try {
  execFileSync(process.execPath, [path.join(here, 'build.mjs'), buildDir], { stdio: 'inherit' });
  execFileSync(process.execPath, [path.join(buildDir, 'session.cjs')], { stdio: 'inherit' });
} catch (e) {
  console.log(`\nKẾT QUẢ: TEST THẤT BẠI (exit ${e.status})`);
  process.exit(1);
} finally {
  fs.rmSync(buildDir, { recursive: true, force: true });
}
