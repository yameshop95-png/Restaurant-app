# tests/sw-cache

Khoá cấu hình service worker cho ảnh nhỏ món (`/site/thumbs/` trong `vite.config.js`):
phải là `StaleWhileRevalidate` + cache `thumbs-v2`, không quay lại `CacheFirst`
(lỗi giữ ảnh cũ 90 ngày, Paul báo 15/12/2026). Chạy: `npm run test:swcache`.
