-- =====================================================================
-- CHỐNG ĐƠN TRÙNG TỪ WEBSITE (20/11/2026). Chạy 1 lần trong Supabase → SQL Editor.
-- Chạy lại nhiều lần cũng không sao. Không xoá dữ liệu nào.
--
-- Website gửi kèm một "mã đơn tạm" (clientKey) cho mỗi lần đặt. Khách bấm Đặt lại vì mạng
-- chập chờn (đơn đã tạo nhưng mất phản hồi) → máy chủ thấy mã đã có, trả lại đúng đơn cũ,
-- không tạo đơn thứ 2. Giữ nguyên mọi kiểm tra cũ (ngày nghỉ, giờ chốt, giá tính lại...).
--
-- CẬP NHẬT 3/12/2026: số lượng món nhận theo bước 0,5 (qty numeric thay vì int) để khách
-- đặt được 0,5 kg / 1,5 kg Bánh cuốn, Bánh ướt trên website. Giao diện chỉ cho hai món
-- đó chọn nửa ký; máy chủ nhận bước 0,5 cho mọi món vì quán luôn xác nhận tay từng đơn
-- web trước khi làm. Chạy lại file này sau khi gộp PR #106 để hàm trên máy chủ ăn khớp.
--
-- CẬP NHẬT PR #113-4 (A5): đơn GIAO HÀNG lưu thêm 'deliverBy' = giờ CUỐI khung giao
-- (ngày giao + deliveryEnd trong Cài đặt website, mặc định 12:00) để app dùng làm
-- hạn chót thay cho deliverAt (giờ ĐẦU khung). Tương thích ngược: app cũ không đọc
-- deliverBy nên chạy file này TRƯỚC hay SAU deploy đều được; đơn cũ không có
-- deliverBy thì app tự suy giờ cuối khung từ Cài đặt hiện tại. Chạy lại file này
-- (toàn bộ, như mọi lần) sau khi gộp PR #113-4.
--
-- CẬP NHẬT 14/12/2026 (khung giờ ship): mỗi khung 15 phút chỉ nhận 1 đơn GIAO HÀNG
-- (đơn đến lấy không giới hạn). Khách trước chọn 7:00 thì khách sau phải chọn 7:15…
-- Máy chủ làm tròn giờ về đầu khung, khoá khung đó trong lúc tạo đơn (hai khách bấm
-- cùng lúc cũng không trùng được), đếm đơn giao chưa huỷ và có hẹn giờ trong khung;
-- đầy thì trả lỗi 'slot_taken' kèm khung trống gần nhất ('next'). deliverBy bây giờ là
-- giờ CUỐI khung 15 phút (7:00 → 7:15) thay cho giờ cuối cả buổi giao.
-- Đổi số phút / số đơn mỗi khung: thêm "deliverySlotMinutes" / "deliverySlotMax" vào
-- webOrdering trong shop_settings (mặc định 15 và 1).
-- Hàm mới delivery_slots(ngày) cho website và bot biết khung nào đã đầy (chỉ trả giờ,
-- không có tên hay số điện thoại khách). Chạy lại toàn bộ file này khi gộp thay đổi.
-- =====================================================================

create index if not exists orders_client_key_idx on public.orders ((data ->> 'clientKey'))
  where data ? 'clientKey';

-- Các khung giờ ship đã đầy của một ngày (giờ quán). Dùng nội bộ trong place_web_order
-- và delivery_slots. Đơn đã huỷ và đơn "chưa hẹn giờ" (timeTbd) không giữ khung.
create or replace function public.delivery_full_slots(p_day date)
returns time[] language sql stable security definer set search_path to '' as $$
  with web as (
    select coalesce((select data -> 'webOrdering' from public.shop_settings where id = 1), '{}'::jsonb) as w
  ), cfg as (
    select least(120, greatest(5, coalesce((w ->> 'deliverySlotMinutes')::int, 15))) as mins,
           least(20, greatest(1, coalesce((w ->> 'deliverySlotMax')::int, 1))) as mx
    from web
  ), ds as (
    select case when o.data ->> 'deliverAt' ~ '^\d{4}-\d\d-\d\dT\d\d:\d\d'
                then ((o.data ->> 'deliverAt')::timestamptz at time zone 'Australia/Sydney') end as at
    from public.orders o
    where o.data ->> 'type' = 'delivery'
      and coalesce(o.data ->> 'status', '') <> 'cancelled'
      and coalesce(o.data ->> 'timeTbd', 'false') <> 'true'
  )
  select coalesce(array_agg(x.s order by x.s), '{}'::time[]) from (
    select time '00:00' + make_interval(mins => (floor(extract(epoch from ds.at::time) / 60 / cfg.mins) * cfg.mins)::int) as s
    from ds, cfg
    where ds.at::date = p_day
    group by 1, cfg.mx
    having count(*) >= cfg.mx
  ) x
$$;
revoke execute on function public.delivery_full_slots(date) from public, anon, authenticated;

-- Công khai cho website và bot: số phút một khung, số đơn mỗi khung và các khung đã đầy
-- của một ngày, dạng "07:00". Chỉ trả giờ, không có thông tin khách. Chỉ nhận ngày trong
-- khoảng hôm qua tới 30 ngày tới.
create or replace function public.delivery_slots(p_day date)
returns jsonb language sql stable security definer set search_path to '' as $$
  with web as (
    select coalesce((select data -> 'webOrdering' from public.shop_settings where id = 1), '{}'::jsonb) as w
  )
  select jsonb_build_object(
    'slotMinutes', least(120, greatest(5, coalesce((w ->> 'deliverySlotMinutes')::int, 15))),
    'max', least(20, greatest(1, coalesce((w ->> 'deliverySlotMax')::int, 1))),
    'full', case when p_day between (now() at time zone 'Australia/Sydney')::date - 1
                                and (now() at time zone 'Australia/Sydney')::date + 30
            then coalesce((select jsonb_agg(to_char(t, 'HH24:MI') order by t)
                           from unnest(public.delivery_full_slots(p_day)) t), '[]'::jsonb)
            else '[]'::jsonb end)
  from web
$$;
revoke execute on function public.delivery_slots(date) from public;
grant execute on function public.delivery_slots(date) to anon, authenticated;

create or replace function public.place_web_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  tz constant text := 'Australia/Sydney';
  shop jsonb := coalesce((select data from public.shop_settings where id = 1), '{}'::jsonb);
  web jsonb := coalesce(shop -> 'webOrdering', '{}'::jsonb);
  zones jsonb := coalesce(shop -> 'shippingZones', public.default_zones());
  lead_min int := greatest(0, coalesce((web ->> 'leadMinutes')::int, 30));
  dday int := coalesce((web ->> 'deliveryDay')::int, 6);
  dstart time := coalesce((web ->> 'deliveryStart')::time, '08:00');
  dend time := coalesce((web ->> 'deliveryEnd')::time, '12:00');
  dcut time := coalesce((web ->> 'deliveryCutoff')::time, '20:00');
  closed jsonb := case when jsonb_typeof(web -> 'closedDates') = 'array' then web -> 'closedDates' else '[]'::jsonb end;
  typ text := payload ->> 'type';
  cname text := btrim(coalesce(payload ->> 'name', ''));
  cphone text := btrim(coalesce(payload ->> 'phone', ''));
  digits text := regexp_replace(coalesce(payload ->> 'phone', ''), '\D', '', 'g');
  addr text := btrim(coalesce(payload ->> 'address', ''));
  note text := left(btrim(coalesce(payload ->> 'note', '')), 300);
  consent boolean := coalesce(payload ->> 'marketingConsent', '') = 'true';
  due timestamptz;
  local_due timestamp;
  it jsonb;
  qty numeric;
  m record;
  items jsonb := '[]'::jsonb;
  subtotal numeric := 0;
  fee numeric := 0;
  z jsonb;
  oid text := gen_random_uuid()::text;
  num int;
  ts text := to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
  cust text;
  consent_patch jsonb := '{}'::jsonb;
  ckey text := nullif(left(btrim(coalesce(payload ->> 'clientKey', '')), 64), '');
  prev record;
  slot_min int := least(120, greatest(5, coalesce((web ->> 'deliverySlotMinutes')::int, 15)));
  slot_local timestamp;
  slot_next timestamp;
  first_slot int;
begin
  -- Chống trùng: khách bấm đặt lại (mạng chập chờn) với cùng mã đơn tạm → trả lại đơn đã tạo, không tạo đơn mới
  if ckey is not null then
    select o.number, o.data into prev from public.orders o
      where o.data ->> 'clientKey' = ckey and o.created_at > now() - interval '2 days' limit 1;
    if found then
      return jsonb_build_object('number', prev.number,
        'subtotal', (select coalesce(sum((i ->> 'price')::numeric * (i ->> 'qty')::numeric), 0) from jsonb_array_elements(prev.data -> 'items') i),
        'fee', coalesce((prev.data ->> 'shippingFee')::numeric, 0),
        'total', (select coalesce(sum((i ->> 'price')::numeric * (i ->> 'qty')::numeric), 0) from jsonb_array_elements(prev.data -> 'items') i)
                 + coalesce((prev.data ->> 'shippingFee')::numeric, 0),
        'deliverAt', prev.data ->> 'deliverAt', 'deliverBy', prev.data ->> 'deliverBy', 'duplicate', true);
    end if;
  end if;

  if coalesce((web ->> 'enabled')::boolean, true) = false then
    return jsonb_build_object('error', 'closed');
  end if;
  if typ is null or typ not in ('pickup', 'delivery') then return jsonb_build_object('error', 'type'); end if;
  if length(cname) < 1 or length(cname) > 80 then return jsonb_build_object('error', 'name'); end if;
  if length(digits) < 8 or length(digits) > 15 or length(cphone) > 30 then return jsonb_build_object('error', 'phone'); end if;
  if typ = 'delivery' and (length(addr) < 5 or length(addr) > 200) then return jsonb_build_object('error', 'address'); end if;

  begin
    due := (payload ->> 'deliverAt')::timestamptz;
  exception when others then
    return jsonb_build_object('error', 'time', 'leadMinutes', lead_min);
  end;
  if due is null then return jsonb_build_object('error', 'time', 'leadMinutes', lead_min); end if;
  local_due := due at time zone tz;

  -- Ngày quán nghỉ (chủ quán chọn trong Cài đặt → Website đặt món)
  if closed ? to_char(local_due, 'YYYY-MM-DD') then
    return jsonb_build_object('error', 'closed_date');
  end if;

  if typ = 'pickup' then
    if due < now() + make_interval(mins => lead_min) - interval '2 minutes' or due > now() + interval '14 days' then
      return jsonb_build_object('error', 'time', 'leadMinutes', lead_min);
    end if;
  else
    -- Giao hàng: đúng ngày giao trong tuần, trong khung giờ, trước hạn chót của hôm trước
    if due > now() + interval '22 days' or extract(dow from local_due) <> dday
       or local_due::time < dstart or local_due::time > dend then
      return jsonb_build_object('error', 'delivery_day');
    end if;
    if (now() at time zone tz) >= (local_due::date - 1) + dcut then
      return jsonb_build_object('error', 'cutoff');
    end if;
    -- Khung giờ ship: làm tròn về đầu khung (7:08 → 7:00), khung phải nằm trong giờ giao
    slot_local := local_due::date + make_interval(mins =>
      (floor(extract(epoch from local_due::time) / 60 / slot_min) * slot_min)::int);
    if slot_local::time < dstart or slot_local::time >= dend then
      return jsonb_build_object('error', 'delivery_day');
    end if;
    local_due := slot_local;
    due := slot_local at time zone tz;
    -- Khoá khung này tới hết lần tạo đơn, rồi mới đếm: hai khách bấm cùng lúc không thể cùng lấy
    perform pg_advisory_xact_lock(hashtextextended('delivery-slot:' || to_char(slot_local, 'YYYY-MM-DD HH24:MI'), 0));
    if slot_local::time = any(public.delivery_full_slots(slot_local::date)) then
      first_slot := ceil(extract(epoch from dstart) / 60 / slot_min)::int * slot_min;
      select g.t into slot_next
        from generate_series(slot_local::date + make_interval(mins => first_slot),
                             slot_local::date + dend - interval '1 second',
                             make_interval(mins => slot_min)) g(t)
        where g.t::time <> all(public.delivery_full_slots(slot_local::date))
        order by abs(extract(epoch from g.t - slot_local)), g.t desc
        limit 1;
      return jsonb_build_object('error', 'slot_taken', 'next', to_char(slot_next, 'HH24:MI'));
    end if;
  end if;

  -- Chống spam: 1 SĐT tối đa 3 đơn / giờ, cả website tối đa 30 đơn / 10 phút
  if (select count(*) from public.web_order_log l where l.phone = digits and l.at > now() - interval '1 hour') >= 3 then
    return jsonb_build_object('error', 'too_many');
  end if;
  if (select count(*) from public.web_order_log l where l.at > now() - interval '10 minutes') >= 30 then
    return jsonb_build_object('error', 'busy');
  end if;

  if jsonb_typeof(payload -> 'items') is distinct from 'array'
     or jsonb_array_length(payload -> 'items') = 0 or jsonb_array_length(payload -> 'items') > 50 then
    return jsonb_build_object('error', 'items');
  end if;
  for it in select value from jsonb_array_elements(payload -> 'items') loop
    begin
      qty := (it ->> 'qty')::numeric;
    exception when others then
      return jsonb_build_object('error', 'items');
    end;
    if qty is null or qty < 0.5 or qty > 50 or qty * 2 <> trunc(qty * 2) then return jsonb_build_object('error', 'items'); end if;
    select mi.id, mi.data into m from public.menu_items mi where mi.id = it ->> 'id';
    if not found then return jsonb_build_object('error', 'unavailable'); end if;
    if coalesce((m.data ->> 'available')::boolean, true) = false then
      return jsonb_build_object('error', 'unavailable', 'item', m.data ->> 'name');
    end if;
    items := items || jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
      'name', m.data ->> 'name',
      'price', (m.data ->> 'price')::numeric,
      'qty', qty,
      'note', nullif(left(btrim(coalesce(it ->> 'note', '')), 120), '')
    )));
    subtotal := subtotal + (m.data ->> 'price')::numeric * qty;
  end loop;

  if typ = 'delivery' then
    z := public.match_zone(addr, zones);
    if z is null then return jsonb_build_object('error', 'zone'); end if;
    fee := coalesce((z ->> 'fee')::numeric, 0);
  end if;

  insert into public.web_order_log (phone) values (digits);
  if random() < 0.02 then
    delete from public.web_order_log where at < now() - interval '30 days';
  end if;
  insert into public.orders (id, data) values (oid, jsonb_build_object(
    'type', typ,
    'customer', jsonb_build_object('name', cname, 'phone', cphone, 'address', case when typ = 'delivery' then addr else '' end),
    'deliverAt', to_char(due at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'table', '',
    'note', note,
    'items', items,
    'shippingFee', fee,
    'discount', 0,
    'status', 'pending',
    'paid', false,
    'paymentMethod', null,
    'paidAt', null,
    'createdAt', ts,
    'createdBy', 'Website',
    'source', 'web',
    'lang', case when payload ->> 'lang' in ('vi', 'en') then payload ->> 'lang' else 'en' end
  ) || case when ckey is not null then jsonb_build_object('clientKey', ckey) else '{}'::jsonb end
    -- Giờ cuối khung ship của đơn giao hàng = đầu khung + số phút một khung (7:00 → 7:15),
    -- đổi về UTC dạng ISO như deliverAt ở trên. Đơn đến lấy không có deliverBy.
    || case when typ = 'delivery' then jsonb_build_object(
         'deliverBy', to_char(((local_due + make_interval(mins => slot_min)) at time zone tz) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
       else '{}'::jsonb end)
  returning number into num;

  -- Khách tích "Đồng ý nhận tin nhắn": ghi lại thời điểm và nguồn. Không tích thì giữ nguyên lựa chọn cũ.
  if consent then
    consent_patch := jsonb_build_object('marketingConsent', true, 'consentAt', ts, 'consentSource', 'web');
  end if;

  select c.id into cust from public.customers c
    where regexp_replace(coalesce(c.data ->> 'phone', ''), '\D', '', 'g') = digits limit 1;
  if cust is null then
    insert into public.customers (id, data) values (gen_random_uuid()::text, jsonb_build_object(
      'name', cname, 'phone', cphone, 'address', case when typ = 'delivery' then addr else '' end, 'lastOrderAt', ts)
      || consent_patch);
  else
    update public.customers set data = data || jsonb_build_object('lastOrderAt', ts)
      || case when typ = 'delivery' then jsonb_build_object('address', addr) else '{}'::jsonb end
      || consent_patch
    where id = cust;
  end if;

  return jsonb_build_object('number', num, 'subtotal', subtotal, 'fee', fee, 'total', subtotal + fee,
    'deliverAt', due,
    'deliverBy', case when typ = 'delivery'
      then to_char(((local_due + make_interval(mins => slot_min)) at time zone tz) at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
      else null end,
    'zone', z ->> 'name');
end $$;
revoke execute on function public.place_web_order(jsonb) from public;
grant execute on function public.place_web_order(jsonb) to anon, authenticated;

-- Kiểm tra: cả ba phải ra true
select pg_get_functiondef('public.place_web_order(jsonb)'::regprocedure) like '%clientKey%' as "đã bật chống trùng",
       pg_get_functiondef('public.place_web_order(jsonb)'::regprocedure) like '%deliverBy%' as "đã bật giờ cuối khung (A5)",
       pg_get_functiondef('public.place_web_order(jsonb)'::regprocedure) like '%slot_taken%' as "đã bật khung giờ ship";
