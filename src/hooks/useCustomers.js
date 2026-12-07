import useCloudList, { dataOf, shallowPatch } from './useCloudList';
import { supabase } from '../lib/supabase';
import { normalizeText } from '../lib/text';
import { phoneKey } from '../lib/phoneKey';

// Danh bạ khách hàng, lưu trên máy chủ dùng chung. Sao lưu/khôi phục bằng file Excel ở tab "Cài đặt app".

export { normalizeText };

// phoneKey DÙNG CHUNG ở lib/phoneKey (D-g, audit 06/12): +61/61 quy về đầu 0
// như duplicates.customerKey và hàm phone_key ở SQL — trước đây hook này chỉ
// lột chữ số nên "+61 412…" và "0412…" thành hai khách khác nhau.
// Khách được nhận diện theo số điện thoại; không có SĐT thì theo tên.
export const customerKey = (c) => phoneKey(c.phone ?? '') || `name:${normalizeText(c.name)}`;
const newId = () => crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;

export function mergeInto(list, incoming) {
  // P1 (Claude soát PR #119): TUYỆT ĐỐI không dựng Map trên TOÀN BỘ danh bạ cũ.
  // Sau khi customerKey dùng phoneKey chung, hai bản ghi cũ có thể trùng khoá
  // ("0412…" và "+61 412…") — Map chỉ giữ bản sau, bản kia rơi khỏi danh sách
  // và write() sẽ gửi DELETE lên máy chủ = tự xoá khách không qua Paul duyệt.
  // Cách đúng: giữ nguyên MỌI phần tử của list; khách mới vào chỉ khớp với bản
  // ĐẦU TIÊN cùng khoá (nếu có) và cập nhật đúng bản đó, không thì thêm mới.
  // Việc gộp khách trùng thật là bước riêng, chờ Paul duyệt danh sách.
  const next = [...list];
  for (const c of incoming) {
    if (!c.name?.trim()) continue;
    const key = customerKey(c);
    const idx = next.findIndex((x) => customerKey(x) === key);
    const prev = idx >= 0 ? next[idx] : undefined;
    // Giữ các thông tin khác đã có của khách (VD: đồng ý nhận tin nhắn), chỉ cập nhật tên / SĐT / địa chỉ
    const merged = {
      ...prev,
      id: prev?.id ?? newId(),
      name: c.name.trim(),
      phone: (c.phone ?? '').trim(),
      address: (c.address || prev?.address || '').trim(),
      lastOrderAt: [prev?.lastOrderAt, c.lastOrderAt].filter(Boolean).sort().pop() ?? null,
      // Thêm khách mới có đánh dấu đồng ý nhận tin: ghi lại thời điểm đồng ý
      ...(c.marketingConsent != null && {
        marketingConsent: c.marketingConsent,
        consentAt: c.marketingConsent ? (prev?.consentAt ?? new Date().toISOString()) : null,
      }),
    };
    if (idx >= 0) next[idx] = merged;
    else next.push(merged);
  }
  return next;
}

const fromRow = (row) => ({ ...row.data, id: row.id });

function write({ added, changed, removed }) {
  const ops = [];
  // D-i (issue #113): khách MỚI thì upsert cả bản ghi; khách đã có thì chỉ vá
  // từng trường đổi qua patch_data như đơn hàng — không ghi đè cả bản ghi
  // (tránh đè mất trường máy khác vừa sửa, ví dụ đồng ý nhận tin).
  const rows = added.map((c) => ({ id: c.id, data: dataOf(c) }));
  if (rows.length) {
    ops.push({
      rowId: rows.length === 1 ? rows[0].id : undefined,
      run: () => supabase.from('customers').upsert(rows),
      spec: { kind: 'upsert', table: 'customers', rows },
      onDone: () => {},
    });
  }
  for (const [old, next] of changed) {
    const patch = shallowPatch(old, next, ['id']);
    if (!Object.keys(patch).length) continue;
    ops.push({
      rowId: next.id,
      run: () => supabase.rpc('patch_data', { table_name: 'customers', row_id: next.id, patch }),
      spec: { kind: 'rpc', name: 'patch_data', args: { table_name: 'customers', row_id: next.id, patch } },
      onDone: () => {},
    });
  }
  for (const c of removed) {
    ops.push({
      rowId: c.id,
      run: () => supabase.from('customers').delete().eq('id', c.id),
      spec: { kind: 'delete', table: 'customers', rowId: c.id },
      onDone: () => {},
    });
  }
  return ops;
}

export default function useCustomers() {
  const { list: customers, setList: setCustomers, ready } = useCloudList('customers', { fromRow, write });

  const saveCustomer = (customer) =>
    setCustomers((prev) => mergeInto(prev, [{ ...customer, lastOrderAt: new Date().toISOString() }]));

  // D-i: lưu thông tin khách KHÔNG đụng lastOrderAt — dùng khi SỬA đơn (sửa đơn
  // không phải một lần đặt hàng mới, không được đẩy khách lên đầu danh sách
  // "khách gần đây"). Khách chưa có trong danh bạ thì thêm mới với lastOrderAt trống.
  const saveCustomerQuiet = (customer) => setCustomers((prev) => mergeInto(prev, [{ ...customer }]));

  // Trả về số khách được thêm mới sau khi gộp, để báo cho người dùng.
  const importCustomers = (list) => {
    const next = mergeInto(customers, list);
    setCustomers(next);
    return next.length - customers.length;
  };

  const updateCustomer = (id, data) =>
    setCustomers((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              name: data.name.trim(),
              phone: data.phone.trim(),
              address: data.address.trim(),
              ...(data.marketingConsent != null && {
                marketingConsent: data.marketingConsent,
                consentAt: data.marketingConsent ? (c.marketingConsent ? c.consentAt : new Date().toISOString()) : null,
              }),
            }
          : c
      )
    );

  const deleteCustomer = (id) => setCustomers((prev) => prev.filter((c) => c.id !== id));

  return { customers, ready, saveCustomer, saveCustomerQuiet, importCustomers, updateCustomer, deleteCustomer };
}

export const sameCustomer = (a, b) => customerKey(a) === customerKey(b);

export const matchesCustomer = (c, query) => {
  const q = normalizeText(query);
  const digits = phoneKey(query);
  return (
    normalizeText(c.name).includes(q) ||
    normalizeText(c.address ?? '').includes(q) ||
    (digits.length >= 3 && phoneKey(c.phone).includes(digits))
  );
};

export function searchCustomers(customers, query, limit = 6) {
  if (!normalizeText(query)) return [];
  return customers
    .filter((c) => matchesCustomer(c, query))
    .sort((a, b) => (b.lastOrderAt ?? '').localeCompare(a.lastOrderAt ?? ''))
    .slice(0, limit);
}
