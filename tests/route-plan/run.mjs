// Chạy test lõi xếp lộ trình (npm run test:routeplan) hoặc backtest đầy đủ
// (npm run backtest:route → node tests/route-plan/run.mjs backtest).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const entry = process.argv[2] === 'backtest' ? 'backtest.mjs' : 'session.mjs';
const buildDir = fs.mkdtempSync(path.join(os.tmpdir(), 'route-plan-test-'));
try {
  execFileSync(process.execPath, [path.join(here, 'build.mjs'), entry, buildDir], { stdio: 'inherit' });
  // Múi giờ của quán đặt cho cả process con NGAY TỪ ĐẦU (đặt trong file test thì muộn:
  // các module đã tạo sẵn mốc ngày giờ trước đó, lệch múi giờ làm sai mốc 10:00 của bản cũ)
  execFileSync(process.execPath, [path.join(buildDir, entry)], { stdio: 'inherit', env: { ...process.env, TZ: 'Australia/Melbourne' } });
} catch (e) {
  console.log(`\nKẾT QUẢ: THẤT BẠI (exit ${e.status})`);
  process.exit(1);
} finally {
  fs.rmSync(buildDir, { recursive: true, force: true });
}
