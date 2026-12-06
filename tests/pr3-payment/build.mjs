// Đóng gói phiên test bằng esbuild. Session render thật OrdersPage/RoutePlanner
// (SSR) nên cần stub supabase + useCustomers + useInventory như tests/pr2-cooking.
// Cách dùng: node tests/pr3-payment/build.mjs <thư-mục-đích>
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
  jsx: 'automatic',
  define: { 'import.meta.env': '{}' },
  plugins: [
    {
      name: 'stubs',
      setup(b) {
        b.onResolve({ filter: /hooks\/useCustomers$/ }, () => ({ path: path.join(here, 'stub-useCustomers.mjs') }));
        b.onResolve({ filter: /hooks\/useInventory$/ }, () => ({ path: path.join(here, 'stub-useInventory.mjs') }));
        b.onResolve({ filter: /supabase(\.js)?$/ }, (args) => (args.path.includes('@supabase') ? undefined : { path: path.join(here, 'stub-supabase.mjs') }));
      },
    },
  ],
});
console.log(`Đã đóng gói test vào ${outdir}`);
