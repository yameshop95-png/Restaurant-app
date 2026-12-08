import { formatMoney } from './format';
import { normalizeText } from '../lib/text';
import { CATEGORIES, DISHES } from './data/dishes';
import { POSTS } from './data/posts';
import { formatPortion } from './format';

// Website nằm dưới /order (cùng deployment với app nhận order). Tên miền chính thức: wodovn.xyz.
export const BASE = '/order';
export const SITE_URL = import.meta.env.VITE_SITE_URL || 'https://www.wodovn.xyz';
export const path = (p = '') => `${BASE}${p}`;
// Blog bật: trang /order/blog và từng bài được dựng sẵn, có trong sitemap.
export const BLOG_ENABLED = true;
// Trang mạng xã hội của quán (chân trang + dữ liệu cho Google)
// messenger: link m.me/<tên trang hoặc id trang>. Để trống thì nút Messenger mở trang Facebook (khách bấm "Nhắn tin" ở đó).
export const SOCIAL = { facebook: 'https://www.facebook.com/share/19sRx1kTJc/', messenger: 'https://m.me/158991760627773' };

const key = (s) =>
  normalizeText(s ?? '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
export const slugify = (s) => key(s).replace(/ /g, '-');

// Ghép món trong thực đơn với nội dung website theo id. Không có id (món mới) thì theo slug hoặc aliases.
export function findDishContent(menuItem) {
  if (!menuItem) return null;
  if (menuItem.id) {
    const byId = DISHES.find((d) => d.id && d.id === menuItem.id);
    if (byId) return byId;
  }
  const nameKey = key(menuItem.name);
  const slug = slugify(menuItem.name || '');
  return (
    DISHES.find(
      (d) => d.slug === slug || (d.aliases ?? []).some((a) => key(a) === nameKey || slugify(a) === slug),
    ) ?? null
  );
}

const categoryOrder = (c) => {
  const i = CATEGORIES.findIndex((x) => x.id === c);
  return i < 0 ? CATEGORIES.length : i;
};

const dishRow = (menuItem, index, content) => ({
  id: menuItem?.id ?? null,
  name: menuItem?.name ?? content?.vi?.name ?? content?.en?.name ?? '',
  price: menuItem ? Number(menuItem.price) : null,
  available: menuItem ? menuItem.available !== false : true,
  portion: String(menuItem?.portion ?? '').trim(),
  content,
  slug: content?.slug ?? (menuItem ? slugify(menuItem.name) : ''),
  index,
});

// Ghép thực đơn trong app (giá, còn / hết) với nội dung website (ảnh, mô tả, định lượng)
export function dishList(menu) {
  if (!menu) return DISHES.filter((c) => c.id).map((c, i) => dishRow(null, i, c));
  const rows = menu.map((m, i) => dishRow(m, i, findDishContent(m)));
  // Nhiều dòng thực đơn dùng chung một nội dung (Bánh chưng và Bánh tét): tách thành món riêng, mỗi món một tên và một trang
  const shared = new Map();
  rows.forEach((r) => r.content && shared.set(r.content, (shared.get(r.content) ?? 0) + 1));
  rows.forEach((r) => {
    if (!r.content || shared.get(r.content) < 2 || !r.name) return;
    const own = (c) => (c ? { ...c, name: [r.name, ...String(c.name ?? '').split(' – ').slice(1)].join(' – ') } : c);
    r.slug = slugify(r.name);
    const v = r.content.variants?.[r.slug];
    r.content = {
      ...r.content,
      slug: r.slug,
      en: { ...own(r.content.en), title: `${r.name} (sticky rice cake)`, ...v?.en },
      vi: { ...own(r.content.vi), ...v?.vi },
    };
  });
  return rows.sort((a, b) => categoryOrder(a.content?.category) - categoryOrder(b.content?.category) || a.index - b.index);
}

// Xếp món còn hàng lên trước, món hết hàng xuống cuối — sort ổn định nên thứ tự
// tương đối bên trong mỗi nhóm còn/hết giữ nguyên như thứ tự thực đơn trong app.
// Chỉ dùng cho hiển thị trang Thực đơn trên website (Paul, 30/11/2026).
export const availableFirst = (items) => [...items].sort((a, b) => (b.available ? 1 : 0) - (a.available ? 1 : 0));

// Thứ tự hiển thị trang Thực đơn (Paul, 08/12/2026): bỏ chia nhóm — một danh
// sách duy nhất. Món còn hàng lên trước; trong mỗi nhóm còn/hết, xếp theo
// lượng bán chạy nhất (tổng số lượng đã bán thật trong app, chốt 08/12/2026).
// Bánh Ướt đứng ngay sau Bánh cuốn (cùng họ vỏ bánh, theo yêu cầu của Paul).
// Món chưa có trong danh sách (món mới) giữ thứ tự thực đơn, đứng sau các món
// đã xếp hạng trong cùng nhóm còn/hết. Chỉ dùng cho trang Thực đơn.
export const MENU_DISPLAY_ORDER = [
  'banh-cuon',
  'banh-uot',
  'gio-lua',
  'cha-bi',
  'banh-gio',
  'moc-gio-song',
  'gio-thu',
  'bo-vien',
  'cha-chien',
  'lap-xuong',
  'tau-hu-singapore',
  'banh-tet',
  'banh-chung',
  'banh-day',
  'cha-bo',
  'banh-tet-chuoi',
  'banh-chung-nho',
  'banh-tet-nho',
  'xoi-khuc',
];
export const menuDisplayOrder = (items) => {
  const rank = new Map(MENU_DISPLAY_ORDER.map((slug, i) => [slug, i]));
  return items
    .map((d, i) => ({ d, i, r: rank.get(d.slug) ?? MENU_DISPLAY_ORDER.length + i }))
    .sort((a, b) => (b.d.available ? 1 : 0) - (a.d.available ? 1 : 0) || a.r - b.r || a.i - b.i)
    .map(({ d }) => d);
};

// Slug các trang món: khi có thực đơn thì chỉ món đang bán (kể cả bánh chưng khi đã có dòng).
export function pageSlugs(menu) {
  const slugs = menu ? dishList(menu).map((d) => d.slug) : DISHES.filter((d) => d.id).map((d) => d.slug);
  return [...new Set(slugs.filter(Boolean))];
}

// Định lượng: lấy trong app trước, không có thì lấy nội dung website. Thêm dấu cách trước đơn vị.
export const dishText = (dish, lang) => {
  const c = dish.content?.[lang] ?? dish.content?.en;
  return {
    name: c?.name ?? dish.name,
    short: c?.short ?? '',
    description: c?.description ?? '',
    portion: formatPortion(dish.portion || c?.portion || '', lang),
    alt: dish.content?.en?.alt || '',
  };
};

export function photoAlt(dish, lang) {
  const name = dishText(dish, lang).name.split(' – ')[0];
  if (!dish?.content?.photo) return name;
  if (lang === 'en' && dish.content.en?.alt) return dish.content.en.alt;
  return name;
}

// Tên trên trang đặt món, không phụ thuộc hoa thường của tên trong máy chủ.
export function checkoutName(menuItem, lang = 'en') {
  const content = findDishContent(menuItem);
  const text = dishText({ ...menuItem, content, portion: menuItem?.portion ?? '' }, lang);
  let name = (text.name || menuItem?.name || '').split(' – ')[0];
  // Nhiều dòng thực đơn dùng chung một trang nội dung (vd Bánh chưng và Bánh tét): giữ tên riêng của từng dòng để khách không nhầm
  if (name.includes(' / ') && menuItem?.name && !menuItem.name.includes('/')) name = menuItem.name;
  return [name, text.portion].filter(Boolean).join(' · ');
}

export function checkoutLine(menuItem, lang = 'en') {
  const name = checkoutName(menuItem, lang);
  const price = menuItem?.price != null && menuItem.price !== '' ? formatMoney(Number(menuItem.price)) : '';
  return [name, price].filter(Boolean).join(' · ');
}

export const findPost = (slug) => POSTS.find((p) => p.slug === slug) ?? null;
export const sortedPosts = () => [...POSTS].sort((a, b) => b.date.localeCompare(a.date));

// Đường dẫn → trang. Trên máy dev trang có thể là /order.html
export function parseRoute(pathname) {
  let p = (pathname || '/')
    .replace(/\/index\.html$/, '')
    .replace(/\.html$/, '')
    .replace(/\/+$/, '');
  if (!p.startsWith(BASE)) return { name: 'home' };
  p = p.slice(BASE.length);
  const parts = p.split('/').filter(Boolean);
  if (!parts.length) return { name: 'home' };
  if (parts[0] === 'menu') return parts[1] ? { name: 'dish', slug: parts[1] } : { name: 'menu' };
  if (parts[0] === 'blog' && BLOG_ENABLED) return parts[1] ? { name: 'post', slug: parts[1] } : { name: 'blog' };
  if (parts[0] === 'checkout') return { name: 'checkout' };
  return { name: 'notfound' };
}

export const formatPostDate = (iso, lang) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-AU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

// Quy định nhận đơn website (chủ quán chỉnh trong app: Cài đặt → Đặt món online)
export function orderingRules(shop) {
  const web = shop?.webOrdering ?? {};
  const num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return {
    lead: num(web.leadMinutes, 30),
    day: num(web.deliveryDay, 6),
    start: web.deliveryStart || '08:00',
    end: web.deliveryEnd || '12:00',
    cutoff: web.deliveryCutoff || '20:00',
  };
}

// Địa chỉ quán không đưa lên website: bỏ khỏi dữ liệu lấy từ máy chủ trước khi dùng hoặc nhúng vào trang
export function publicData(data) {
  if (!data?.shop) return data;
  const { shopAddress, ...shop } = data.shop; // eslint-disable-line no-unused-vars
  return { ...data, shop };
}
