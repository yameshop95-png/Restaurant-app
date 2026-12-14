// Đọc tin nhắn khách: tìm món và số lượng ("2 bánh cuốn, 1 giò lụa", "1kg rưỡi banh uot", "cha bo x2").
// Không dùng AI: so tên món (bỏ dấu) với thực đơn đang bán, nên không bao giờ bịa ra món lạ.
import { normalizeText } from '../lib/text.js';

export const norm = (s) =>
  ` ${normalizeText(String(s ?? ''))
    .replace(/(\d)[.,](\d)/g, '$1p$2') // 1,5 / 1.5 → 1p5 (giữ số thập phân qua bước bỏ dấu câu)
    .replace(/(\d)([a-oq-z]|p(?!\d))/g, '$1 $2') // 1kg → 1 kg, 9h30 → 9 h30
    .replace(/(?<!\d)([a-z])(\d)/g, "$1 $2") // x2 → x 2, h30 → h 30 (không tách 1p5)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()} `;

const WORD_NUM = {
  mot: 1, hai: 2, ba: 3, bon: 4, nam: 5, sau: 6, bay: 7, tam: 8, chin: 9, muoi: 10,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  a: 1, an: 1,
};

function numOf(tok) {
  if (/^\d+(p\d+)?$/.test(tok)) return Number(tok.replace('p', '.'));
  if (tok === 'nua' || tok === 'half') return 0.5;
  return WORD_NUM[tok] ?? null;
}

// Số lượng trong một đoạn chữ (đoạn trước tên món). "1 ky ruoi" = 1,5; "nua ky" = 0,5.
function qtyIn(tokens) {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const n = numOf(tokens[i]);
    if (n == null) continue;
    // "a"/"an" chỉ tính khi đứng ngay trước tên món ("a box of" thì bỏ)
    if ((tokens[i] === 'a' || tokens[i] === 'an') && i !== tokens.length - 1) continue;
    const after = tokens.slice(i + 1);
    const half = after.includes('ruoi') && n >= 1 && Number.isInteger(n) ? 0.5 : 0;
    return n + half;
  }
  return null;
}

// Tên gọi khác của từng món: tên trong thực đơn, từng phần quanh "/" và "–",
// và tên tiếng Việt / tiếng Anh trên website (src/site/data/dishes.js) nếu có.
export function buildIndex(menu, dishes = []) {
  const byId = new Map(dishes.map((d) => [d.id, d]));
  const aliases = [];
  const add = (alias, item) => {
    const a = norm(alias).trim();
    if (a.length < 3 || /^\d+$/.test(a)) return;
    if (!aliases.some((x) => x.alias === a && x.id === item.id)) aliases.push({ alias: a, id: item.id });
  };
  for (const item of menu) {
    const names = [item.name];
    const extra = byId.get(item.id);
    if (extra) names.push(extra.vi?.name, extra.en?.name);
    for (const n of names.filter(Boolean)) {
      add(n, item);
      for (const part of String(n).split(/\s+[–-]\s+|\s*\/\s*/)) add(part, item);
      const amp = String(n).split(/\s*&\s*/);
      if (amp.length > 1) add(amp[0], item);
    }
  }
  // Tên giống nhau ở hai món thì bỏ, để không đoán bừa
  const count = new Map();
  for (const a of aliases) count.set(a.alias, (count.get(a.alias) ?? 0) + 1);
  return aliases.filter((a) => count.get(a.alias) === 1).sort((a, b) => b.alias.length - a.alias.length);
}

const UNIT = new Set(['kg', 'ky', 'ki', 'kilo', 'kilos', 'hop', 'box', 'boxes', 'cai', 'cay', 'phan', 'pcs', 'piece', 'pieces', 'goi', 'pack', 'packs', 'of', 'x', 'ruoi']);

// Kết quả: { items: [{ id, qty }], unknown: ['đoạn không hiểu'] }
export function parseItems(text, index) {
  const items = [];
  const unknown = [];
  const segments = String(text ?? '')
    .replace(/(\d),(\d)/g, '$1.$2')
    .split(/[,;\n+]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const seg of segments) {
    const t = norm(seg);
    const taken = [];
    for (const { alias, id } of index) {
      let from = 0;
      for (;;) {
        const at = t.indexOf(` ${alias} `, from);
        if (at < 0) break;
        const start = at + 1;
        const end = start + alias.length;
        if (!taken.some((m) => start < m.end && end > m.start)) taken.push({ start, end, id });
        from = at + 1;
      }
    }
    taken.sort((a, b) => a.start - b.start);
    if (!taken.length) {
      const leftover = t.trim().split(' ').filter((w) => w && !UNIT.has(w) && numOf(w) == null);
      if (leftover.length) unknown.push(seg);
      continue;
    }
    let used = 0; // chỗ đã đọc tới (để số sau tên món không bị món sau lấy lại)
    taken.forEach((m, i) => {
      const before = t.slice(used, m.start).trim().split(' ').filter(Boolean);
      let qty = qtyIn(before);
      let next = m.end;
      if (qty == null) {
        const until = i + 1 < taken.length ? taken[i + 1].start : t.length;
        const after = t.slice(m.end, until).trim().split(' ').filter(Boolean);
        const k = after.findIndex((w) => numOf(w) != null && w !== 'a' && w !== 'an');
        if (k >= 0 && after.slice(0, k).every((w) => UNIT.has(w))) {
          qty = qtyIn(after.slice(0, k + 2));
          next = m.end + 1 + after.slice(0, k + 1).join(' ').length;
        }
      }
      used = next;
      const prev = items.find((x) => x.id === m.id);
      if (prev) prev.qty += qty ?? 1;
      else items.push({ id: m.id, qty: qty ?? 1 });
    });
  }
  return { items, unknown };
}

// Câu hỏi (giá, còn hay hết) chứ không phải đặt món: "bánh cuốn giá bao nhiêu?", "còn giò lụa không"
export function isQuestion(text) {
  const t = norm(text);
  return /\?/.test(String(text)) || / (gia|bao nhieu|price|how much|con khong|con ko|co khong|co ko|het chua|available|do you have) /.test(t);
}

// Nhận ra ý khách trong câu chữ (không phải nút bấm)
export function intentOf(text) {
  const t = norm(text);
  const has = (re) => re.test(t);
  if (has(/ (di ung|allerg\w*|gluten|dau phong|peanut\w*|nut|nuts|halal|chay|vegan|vegetarian|thanh phan|ingredient\w*|tom|shrimp|seafood) /))
    return 'allergy';
  // Xin số tài khoản để chuyển khoản: James tự gửi (14/12), bot không bao giờ gửi số tài khoản
  if (has(/ (so tai khoan|stk|tai khoan ngan hang|tk ngan hang|thong tin chuyen khoan|chuyen khoan (vao|qua|cho|toi) (dau|so nao|tk nao|tai khoan nao)|chuyen khoan the nao|chuyen khoan sao|bsb|account number|account details|bank details|bank account|payid|pay id) /))
    return 'bank';
  if (has(/ (nhan vien|nguoi that|gap chu|gap nguoi|noi chuyen voi|human|staff|real person|agent|owner) /)) return 'human';
  if (has(/ (huy|huy don|cancel|thoi khong dat) /)) return 'cancel';
  if (has(/ (xong|het roi|du roi|vay thoi|thoi|done|that s all|thats all|finish\w*|ok xong|chot|chot don|checkout) /)) return 'done';
  if (has(/ (menu|thuc don|co mon gi|mon gi|ban gi|gia|bao nhieu tien|price\w*|how much) /)) return 'menu';
  if (has(/ (dat mon|dat hang|order|mua|lay|muon dat|book) /)) return 'order';
  if (has(/ (giao|ship|delivery|deliver|phi ship|dia chi|address|o dau|where|gio mo|mo cua|open|hours|thanh toan|tra tien|pay\w*|chuyen khoan|cash) /))
    return 'info';
  if (has(/ (hi|hello|hey|chao|xin chao|alo|good morning|morning) /)) return 'hello';
  if (has(/ (cam on|thanks|thank you|thank|ty) /)) return 'thanks';
  return null;
}

// Đoán ngôn ngữ: có dấu tiếng Việt hoặc từ tiếng Việt quen thuộc → 'vi'
export function langOf(text, fallback = 'vi') {
  const s = String(text ?? '');
  if (/[àáạảãâấầẩẫậăắằẳẵặèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹđ]/i.test(s)) return 'vi';
  // Tên món là tiếng Việt nên không tính; đếm từ thường dùng của mỗi thứ tiếng
  const words = norm(s).trim().split(' ');
  const VI = new Set(['mon', 'dat', 'cho', 'minh', 'em', 'anh', 'chi', 'khong', 'ko', 'nhe', 'nha', 'oi', 'lay', 'giao', 'chao', 'voi', 'va', 'muon', 'bao', 'nhieu', 'duoc', 'roi', 'gi', 'nao', 'nhieu', 'giup', 'xin']);
  const EN = new Set(['i', 'want', 'would', 'like', 'please', 'can', 'could', 'order', 'the', 'and', 'what', 'how', 'hi', 'hello', 'thanks', 'thank', 'pickup', 'delivery', 'have', 'you', 'do', 'my', 'is', 'are', 'for', 'to', 'get']);
  const vi = words.filter((w) => VI.has(w)).length;
  const en = words.filter((w) => EN.has(w)).length;
  if (vi > en) return 'vi';
  if (en > vi) return 'en';
  return fallback;
}
