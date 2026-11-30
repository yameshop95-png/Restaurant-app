// Đóng gói phiên test bằng esbuild. src/site/lib.js chỉ kéo dữ liệu tĩnh
// (data/dishes, data/posts) + format/text thuần — không cần stub, chỉ cần
// định nghĩa import.meta.env cho bản cjs.
// Cách dùng: node tests/menu-sort/build.mjs <thư-mục-đích>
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
  define: { 'import.meta.env.VITE_SITE_URL': '""' },
});
console.log(`Đã đóng gói test vào ${outdir}`);
