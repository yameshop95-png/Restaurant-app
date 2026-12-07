-- =====================================================================
-- D-j (issue #113, PR 6): hợp nhất match_zone (SQL) với matchZone (JS)
-- ---------------------------------------------------------------------
-- TRẠNG THÁI: file này CHỈ nằm trong repo. James KHÔNG chạy lên DB live.
-- Paul chạy file này trên Supabase SQL Editor TRƯỚC hay SAU khi deploy
-- đều được: hàm tương thích ngược (cùng tên, cùng chữ ký, cùng kết quả
-- với địa chỉ không dấu; chỉ khác ở địa chỉ/place CÓ dấu tiếng Việt, nay
-- khớp với JS). Chạy lại nhiều lần không lỗi (create or replace).
--
-- Lệch cũ (D12): JS bỏ dấu qua normalizeText (NFD + bỏ dấu + đ→d) rồi mới
-- so khớp, SQL chỉ lower() nên "Đường Láng, Hà Nội" kiểu có dấu không
-- khớp được place. Nay SQL chuẩn hoá bằng translate() với bảng ký tự
-- tiếng Việt dưới đây — tương đương normalizeText của JS cho tiếng Việt
-- (đây là mirror thủ công: sửa bảng này thì sửa cả nhận xét ở
-- src/lib/text.js / src/lib/shippingZones.js nếu quy ước thay đổi).
-- =====================================================================

create or replace function public.match_zone(address text, zones jsonb)
returns jsonb language plpgsql immutable set search_path to '' as $$
declare
  norm text := translate(lower(coalesce(address, '')), 'àáạảãâấầẩẫậăắằẳẵặèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd');
  t text := ' ' || btrim(regexp_replace(norm, '[^a-z0-9]+', ' ', 'g')) || ' ';
  z jsonb;
  p text;
  k text;
  rest text;
  pos int;
  hit boolean;
  score numeric;
  best jsonb;
  best_score numeric := -1;
begin
  if btrim(t) = '' then return null; end if;
  for z in select value from jsonb_array_elements(coalesce(zones, '[]'::jsonb)) loop
    for p in select value from jsonb_array_elements_text(coalesce(z -> 'places', '[]'::jsonb)) loop
      k := btrim(regexp_replace(translate(lower(p), 'àáạảãâấầẩẫậăắằẳẵặèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹđ', 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd'), '[^a-z0-9]+', ' ', 'g'));
      continue when k = '';
      hit := false;
      rest := t;
      loop
        pos := strpos(rest, ' ' || k || ' ');
        exit when pos = 0;
        if substr(rest, pos + length(k) + 2) !~ '^(st|street|rd|road|pl|place|ave|avenue|dr|drive|cres|crescent|ct|court|way|ln|lane|hwy|highway|pde|parade|cct|circuit|cl|close|tce|terrace|blvd|gr|grove)\M' then
          hit := true;
          exit;
        end if;
        rest := substr(rest, pos + 1);
      end loop;
      continue when not hit;
      score := case when k ~ '^\d+$' then length(k) / 100.0 else length(k) end;
      if score > best_score then
        best := z;
        best_score := score;
      end if;
    end loop;
  end loop;
  return best;
end $$;
