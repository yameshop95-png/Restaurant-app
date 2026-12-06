-- =====================================================================
-- PR 5 của issue #113 — Đồng bộ an toàn (A6, A7, D-h)
--
-- Paul chạy file này trên Supabase (SQL Editor). Chạy lại nhiều lần không lỗi.
-- TƯƠNG THÍCH NGƯỢC: file chỉ THÊM 3 hàm mới, không đổi bảng / hàm cũ:
--   - App cũ (chưa có PR 5) không gọi các hàm này → chạy như trước.
--   - App mới CHƯA có các hàm này vẫn chạy: gặp lỗi "hàm không tồn tại" thì
--     app tự lùi về cách ghi cũ (patch_data / ghi cả khối). Vì vậy Paul chạy
--     file này TRƯỚC hay SAU khi deploy app mới đều an toàn.
--
-- A6: set_order_status / set_order_paid chỉ đổi khi giá trị trên máy chủ
--     vẫn đúng bằng `from` mà máy gửi lên; khác thì trả conflict (không ghi).
-- A7 + D-h: patch_shop_setting vá TỪNG KHOÁ của shop_settings thay vì ghi
--     đè cả khối. Riêng khoá prepPrintMarks: mọi thành viên được ghi (qua
--     hàm này) để nhân viên in phiếu làm hàng vẫn lưu được mốc in (S9);
--     các khoá còn lại chỉ chủ quán.
-- =====================================================================

-- --- A6: đổi trạng thái đơn có kiểm tra giá trị hiện tại ---------------
create or replace function public.set_order_status(
  p_id text,
  p_from text,
  p_to text,
  p_shipped_at timestamptz default null
)
returns jsonb language plpgsql set search_path to '' as $$
declare
  cur text;
begin
  select data ->> 'status' into cur from public.orders where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'missing', true);
  end if;
  if cur is distinct from p_from then
    return jsonb_build_object('ok', false, 'conflict', true, 'current', cur);
  end if;
  update public.orders
     set data = data || jsonb_build_object('status', p_to, 'shippedAt', to_jsonb(p_shipped_at))
   where id = p_id;
  return jsonb_build_object('ok', true, 'current', p_to);
end $$;

-- --- A6: đổi trạng thái thu tiền, cùng nguyên tắc ----------------------
create or replace function public.set_order_paid(
  p_id text,
  p_from boolean,
  p_paid boolean,
  p_method text default null,
  p_paid_at timestamptz default null
)
returns jsonb language plpgsql set search_path to '' as $$
declare
  cur boolean;
begin
  -- Đơn rất cũ / dữ liệu chuyển từ trước có thể KHÔNG có trường paid: coi như
  -- chưa thu (coalesce về false) — khớp cách app gửi from = old.paid ?? false.
  -- Thiếu coalesce thì cur = null, luôn trả conflict, đơn không bao giờ thu được
  -- tiền (Claude bắt được khi soát PR #118 trên Postgres thật).
  select coalesce((data ->> 'paid')::boolean, false) into cur from public.orders where id = p_id;
  if not found then
    return jsonb_build_object('ok', false, 'missing', true);
  end if;
  if cur is distinct from p_from then
    return jsonb_build_object('ok', false, 'conflict', true, 'current', cur);
  end if;
  update public.orders
     set data = data || jsonb_build_object(
           'paid', p_paid,
           'paymentMethod', to_jsonb(p_method),
           'paidAt', to_jsonb(p_paid_at)
         )
   where id = p_id;
  return jsonb_build_object('ok', true, 'current', p_paid);
end $$;

-- --- A7 + D-h: vá từng khoá cài đặt quán -------------------------------
create or replace function public.patch_shop_setting(p_key text, p_value jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  if p_key not in (
    'shopName', 'shopPhone', 'shopAddress', 'logo', 'shippingZones',
    'webOrdering', 'weatherLog', 'prepPrintMarks', 'fuelPriceAuto', 'routeMode'
  ) then
    raise exception 'Khoá cài đặt không hợp lệ: %', p_key;
  end if;
  -- Mốc in phiếu làm hàng: mọi thành viên đều ghi được (nhân viên in phiếu
  -- cũng phải lưu mốc, nếu không các máy khác không thấy "Danh sách thêm").
  -- Mọi khoá khác giữ nguyên quyền chủ quán như RLS hiện tại.
  if p_key = 'prepPrintMarks' then
    if not public.is_member() then raise exception 'Không có quyền'; end if;
  elsif public.my_role() is distinct from 'owner' then
    raise exception 'Chỉ chủ quán mới sửa được';
  end if;
  update public.shop_settings
     set data = data || jsonb_build_object(p_key, p_value)
   where id = 1;
  if not found then
    raise exception 'Không tìm thấy dòng cài đặt quán';
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- --- Quyền gọi hàm (theo đúng mẫu của sql/schema.sql) ------------------
revoke execute on function
  public.set_order_status(text, text, text, timestamptz),
  public.set_order_paid(text, boolean, boolean, text, timestamptz),
  public.patch_shop_setting(text, jsonb)
  from public, anon;
grant execute on function
  public.set_order_status(text, text, text, timestamptz),
  public.set_order_paid(text, boolean, boolean, text, timestamptz),
  public.patch_shop_setting(text, jsonb)
  to authenticated;
