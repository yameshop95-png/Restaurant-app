-- =====================================================================
-- D-g (issue #113, PR 6): phone_key dùng chung cho SQL
-- ---------------------------------------------------------------------
-- TRẠNG THÁI: file này CHỈ nằm trong repo. James KHÔNG chạy lên DB live
-- và KHÔNG gộp khách nào. Paul chạy file này trên Supabase SQL Editor
-- TRƯỚC hay SAU khi deploy đều được (chỉ THÊM hàm mới, tương thích
-- ngược, chạy lại nhiều lần không lỗi), rồi chạy riêng câu SELECT ở
-- cuối file để xem danh sách khách trùng và DUYỆT trước khi gộp.
--
-- Mirror của src/lib/phoneKey.js: chỉ giữ chữ số; đầu số Úc viết quốc
-- tế (+61 / 61 / 0061) quy về dạng nội địa bắt đầu bằng 0, để
-- "0412 345 678" và "+61 412 345 678" cho cùng một khoá.
-- =====================================================================

create or replace function public.phone_key(phone text)
returns text language sql immutable set search_path to '' as $$
  select case
    when d like '0061%' then '0' || substr(d, 5)
    when d like '61%' and length(d) >= 11 then '0' || substr(d, 3)
    else d
  end
  from (select regexp_replace(coalesce(phone, ''), '\D', '', 'g') as d) s
$$;

-- ---------------------------------------------------------------------
-- CHỈ ĐỌC — danh sách khách có thể trùng theo phone_key (chạy riêng câu
-- này, KHÔNG sửa dữ liệu): mỗi dòng là một khoá SĐT có ≥ 2 bản ghi khách.
-- Paul duyệt danh sách này trước; việc gộp (nếu có) làm ở bước riêng.
-- ---------------------------------------------------------------------
-- select public.phone_key(data ->> 'phone') as phone_key,
--        count(*) as so_ban_ghi,
--        string_agg(data ->> 'name', ' | ' order by data ->> 'name') as cac_ten,
--        string_agg(id::text, ', ') as customer_ids
-- from public.customers
-- where length(public.phone_key(data ->> 'phone')) >= 8
-- group by 1
-- having count(*) > 1
-- order by so_ban_ghi desc, phone_key;
