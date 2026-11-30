// Đóng gói phiên test bằng esbuild. prep.js chỉ kéo stats/dishKey/saleDate/text — toàn hàm thuần, không cần stub.
// Cách dùng: node tests/prep-week/build.mjs <thư-mục-đích>
import path from 'node:path';
import { build } from 'esbuild';

const here = path.dirname(new URL(import.meta.url).pathname);
const outdir = process.argv[2];

await build({
  entryPoints: [path.join(here, 'session.mjs')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  outfile: path.join(outdir, 'session.cjs'),
  logLevel: 'warning',
});
console.log(`Đã đóng gói test vào ${outdir}`);
