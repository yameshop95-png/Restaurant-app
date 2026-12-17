-- =====================================================================
-- BOT MESSENGER (14/12/2026). Chạy 1 lần trong Supabase → SQL Editor. Chạy lại cũng không sao.
-- Không đụng tới đơn, khách hay thực đơn.
--
-- Tạo bảng bot_sessions: nhớ mỗi khách đang ở bước nào (giỏ hàng, giờ lấy, tên, SĐT) giữa các tin nhắn.
-- Bật RLS và KHÔNG có policy: app và website không đọc được bảng này; chỉ máy chủ Vercel
-- (khoá SUPABASE_SERVICE_KEY) đọc / ghi. Bot tự xoá cuộc trò chuyện im lặng quá 60 ngày.
-- Bot đặt đơn bằng hàm place_web_order có sẵn (giống website), nên không cần sửa hàm nào khác.
-- =====================================================================

create table if not exists public.bot_sessions (
  psid text primary key,          -- mã khách do Messenger cấp riêng cho Page (không phải SĐT hay tên)
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists bot_sessions_updated_at_idx on public.bot_sessions (updated_at);
alter table public.bot_sessions enable row level security;
revoke all on public.bot_sessions from anon, authenticated;

-- Kiểm tra: phải ra 1 dòng, rls = true
select relname, relrowsecurity as rls from pg_class where relname = 'bot_sessions';
