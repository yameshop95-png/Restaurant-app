// Khoá SĐT DÙNG CHUNG (D-g, audit 06/12 — D6): trước đây app có 3 cách nhận
// diện khách theo SĐT khác nhau (useCustomers lấy mọi chữ số, duplicates cần
// ≥ 8 số, SQL so khớp chữ số chính xác) và KHÔNG nơi nào quy đổi mã nước Úc,
// nên "0412 345 678" và "+61 412 345 678" thành HAI khách khác nhau — nợ,
// khách quay lại và cảnh báo trùng đều tách đôi.
//
// Quy ước chung duy nhất: chỉ giữ chữ số; đầu số Úc viết quốc tế (+61 / 61 /
// 0061) được quy về dạng nội địa bắt đầu bằng 0. Các dạng khác giữ nguyên
// chữ số. Bản SQL mirror nằm ở sql/phone_key.sql (hàm phone_key(text)) —
// sửa quy ước này thì sửa cả hai nơi.
export function phoneKey(phone) {
  let digits = String(phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('0061')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('61') && digits.length >= 11) digits = `0${digits.slice(2)}`;
  return digits;
}
