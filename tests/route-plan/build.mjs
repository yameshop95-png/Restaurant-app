// Đóng gói bằng esbuild (có sẵn qua vite), thay hooks/useCustomers bằng bản rút gọn
// như tests/batches. Cách dùng: node tests/route-plan/build.mjs <tệp vào> <thư mục đích>
import path from 'node:path';
import { build } from 'esbuild';

const here = path.dirname(new URL(import.meta.url).pathname);
const [entry, outdir] = process.argv.slice(2);
await build({
  entryPoints: [path.join(here, entry)],
  bundle: true,
  platform: 'node',
  format: 'esm',
  outfile: path.join(outdir, entry),
  logLevel: 'warning',
  plugins: [
    {
      name: 'stub-usecustomers',
      setup(b) {
        b.onResolve({ filter: /hooks\/useCustomers$/ }, () => ({ path: path.join(here, 'stub-useCustomers.mjs') }));
      },
    },
  ],
});
