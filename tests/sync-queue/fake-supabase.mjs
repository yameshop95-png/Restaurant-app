// Supabase giả cho test hàng đợi đồng bộ: "máy chủ" là file server.json trong thư mục phiên,
// mạng điều khiển bằng file net.json ({ down: true } = mất mạng, { failPatch: true } = máy chủ từ chối patch_data).
// Chỉ dùng cho test (tests/sync-queue) — esbuild thay module src/lib/supabase bằng file này khi đóng gói test,
// app thật không bao giờ chạy file này.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.env.SYNC_TEST_DIR;
const serverFile = path.join(dir, 'server.json');
const netFile = path.join(dir, 'net.json');

const readJson = (f, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch {
    return fallback;
  }
};
const readDb = () => readJson(serverFile, { tables: {} });
const writeDb = (db) => fs.writeFileSync(serverFile, JSON.stringify(db));
const net = () => readJson(netFile, {});

const netError = () => ({ data: null, error: { message: 'TypeError: fetch failed' } }); // không có code → lỗi mạng
const denied = (what) => ({ data: null, error: { code: '42501', message: `permission denied for ${what}` } });

// Giống hệt src/lib/supabase.js
export const isNetworkError = (error) => !error?.code || /fetch|network|timeout|load failed/i.test(error.message ?? '');
export const isMissingFunctionError = (error) =>
  error?.code === 'PGRST202' ||
  error?.code === '42883' ||
  /could not find the function|function .* does not exist/i.test(error?.message ?? '');

class Query {
  constructor(table, action, payload) {
    this.table = table;
    this.action = action;
    this.payload = payload;
  }
  select() {
    this.wantSelect = true;
    return this;
  }
  eq(_key, value) {
    this.idValue = value;
    return this;
  }
  then(res, rej) {
    return Promise.resolve()
      .then(() => this.exec())
      .then(res, rej);
  }
  exec() {
    if (net().down) return netError();
    const db = readDb();
    const t = (db.tables[this.table] ??= {});
    if (this.action === 'upsert') {
      for (const row of this.payload) t[row.id] = JSON.parse(JSON.stringify(row));
      writeDb(db);
      return { data: this.wantSelect ? this.payload.map((r) => ({ ...t[r.id] })) : null, error: null };
    }
    if (this.action === 'delete') {
      delete t[this.idValue];
      writeDb(db);
      return { data: null, error: null };
    }
    if (this.action === 'update') {
      const matched = Boolean(t[this.idValue]);
      if (matched) Object.assign(t[this.idValue], JSON.parse(JSON.stringify(this.payload)));
      writeDb(db);
      // Có .select() thì trả các dòng đã ghi (rỗng = 0 dòng, A7 dựa vào đây)
      return { data: this.wantSelect ? (matched ? [{ ...t[this.idValue] }] : []) : null, error: null };
    }
    return { data: null, error: null };
  }
}

function rpcExec(name, args) {
  if (net().down) return netError();
  const db = readDb();
  if (name === 'patch_data') {
    if (net().failPatch) return denied('patch_data');
    const row = db.tables[args.table_name]?.[args.row_id];
    // Giống máy chủ thật: vá cột data theo từng trường cấp 1; không có dòng thì vẫn báo thành công (0 dòng)
    if (row) Object.assign(row.data, JSON.parse(JSON.stringify(args.patch)));
    writeDb(db);
    return { data: null, error: null };
  }
  // PR 5 (issue #113): 3 RPC của sql/sync_safety.sql — chép đúng ngữ nghĩa SQL.
  // net.noRpc = true giả lập Paul chưa chạy file SQL → trả 42883 như Postgres thật.
  if (name === 'set_order_status' || name === 'set_order_paid' || name === 'patch_shop_setting') {
    if (net().noRpc) return { data: null, error: { code: '42883', message: `function ${name} does not exist` } };
    if (name === 'patch_shop_setting') {
      const row = (db.tables.shop_settings ??= {})[1];
      if (!row) return { data: null, error: { message: 'Không tìm thấy dòng cài đặt quán' } };
      row.data = { ...row.data, [args.p_key]: JSON.parse(JSON.stringify(args.p_value)) };
      writeDb(db);
      return { data: { ok: true }, error: null };
    }
    const row = db.tables.orders?.[args.p_id];
    if (!row) return { data: { ok: false, missing: true }, error: null };
    if (name === 'set_order_status') {
      const cur = row.data.status;
      if (cur !== args.p_from) return { data: { ok: false, conflict: true, current: cur }, error: null };
      Object.assign(row.data, { status: args.p_to, shippedAt: args.p_shipped_at ?? null });
      writeDb(db);
      return { data: { ok: true, current: args.p_to }, error: null };
    }
    const curPaid = row.data.paid ?? false;
    if (curPaid !== args.p_from) return { data: { ok: false, conflict: true, current: curPaid }, error: null };
    Object.assign(row.data, { paid: args.p_paid, paymentMethod: args.p_method ?? null, paidAt: args.p_paid_at ?? null });
    writeDb(db);
    return { data: { ok: true, current: args.p_paid }, error: null };
  }
  if (name === 'set_menu_available') {
    const row = db.tables.menu_items?.[args.item_id];
    if (row) row.data.available = args.is_available;
    writeDb(db);
    return { data: null, error: null };
  }
  return { data: null, error: { code: '42883', message: `function ${name} does not exist` } };
}

export const supabase = {
  from: (table) => ({
    upsert: (rows) => new Query(table, 'upsert', rows),
    delete: () => new Query(table, 'delete'),
    update: (values) => new Query(table, 'update', values),
  }),
  rpc: (name, args) => ({ then: (res, rej) => Promise.resolve().then(() => rpcExec(name, args)).then(res, rej) }),
};
