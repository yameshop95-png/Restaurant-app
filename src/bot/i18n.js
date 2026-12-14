// Câu chữ của bot. Sửa câu ở đây; giữ nút bấm (title) ≤ 20 ký tự vì Messenger cắt bớt.
const money = (n) => '$' + Number(n).toFixed(2);
const qtyText = (q) => String(q).replace('.', ',');

const VI_DAYS = ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const EN_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function dayVi(key, dow) {
  const [, m, d] = key.split('-');
  return `${VI_DAYS[dow]} ${Number(d)}/${Number(m)}`;
}
function dayEn(key, dow) {
  const [, m, d] = key.split('-');
  return `${EN_DAYS[dow]} ${Number(d)} ${EN_MONTHS[Number(m) - 1]}`;
}
const timeVi = (t) => t.replace(/^0(\d)/, '$1').replace(':', 'h').replace(/h00$/, 'h');
const timeEn = (t) => {
  const [h, m] = t.split(':').map(Number);
  const hh = h % 12 || 12;
  return `${hh}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`;
};

export const T = {
  vi: {
    money,
    day: dayVi,
    time: timeVi,
    hello: (shop) =>
      `Chào bạn, mình là trợ lý tự động của ${shop || 'quán'} 👋 Mình gửi thực đơn, nhận đặt món và báo giờ lấy / giao. ` +
      `Cần nói chuyện với người thật thì bấm "Gặp nhân viên".`,
    btnMenu: 'Xem thực đơn',
    btnOrder: 'Đặt món',
    btnInfo: 'Giờ & giao hàng',
    btnHuman: 'Gặp nhân viên',
    btnWeb: 'Đặt trên website',
    btnDone: 'Xong, chốt đơn',
    btnClear: 'Xoá giỏ',
    btnPickup: 'Đến lấy',
    btnDelivery: 'Giao tận nơi',
    btnOtherTime: 'Giờ khác',
    btnNoNote: 'Không có',
    btnConfirm: 'Xác nhận đặt',
    btnEdit: 'Sửa món',
    btnCancel: 'Huỷ',
    btnPickupInstead: 'Đổi sang đến lấy',
    menuTitle: 'Thực đơn tuần này:',
    soldOut: (names) => `Đang hết: ${names.join(', ')}.`,
    menuEmpty: 'Thực đơn đang cập nhật, bạn quay lại sau nhé.',
    howToOrder: 'Bạn gõ tên món và số lượng, ví dụ: "2 bánh cuốn, 1 giò lụa". Gõ nhiều lần để thêm món.',
    added: (lines, total) => `Giỏ của bạn:\n${lines}\nTạm tính: ${money(total)}\nThêm món thì gõ tiếp, đủ rồi thì bấm "Xong, chốt đơn".`,
    line: (q, name, sum) => `• ${qtyText(q)} x ${name} – ${money(sum)}`,
    notUnderstood: (bits) => `Mình chưa tìm thấy món: ${bits.join(', ')}. Bạn xem thực đơn rồi gõ lại đúng tên món giúp mình nhé.`,
    unavailable: (name) => `Xin lỗi, ${name} đang hết. Bạn chọn món khác nhé.`,
    badQty: (name) => `${name} chỉ đặt theo số nguyên (1, 2, 3...). Bạn gõ lại số lượng giúp mình.`,
    tooMuch: 'Mỗi món tối đa 50. Đặt số lượng lớn hơn bạn bấm "Gặp nhân viên" nhé.',
    cartEmpty: 'Giỏ đang trống. Bạn gõ tên món và số lượng để đặt nhé.',
    cleared: 'Mình đã xoá giỏ hàng.',
    priceOf: (lines) => `Giá hiện tại:\n${lines}\nMuốn đặt thì bấm "Đặt món" rồi gõ số lượng nhé.`,
    priceLine: (name, price, portion, ok) => `• ${name}${portion ? ` (${portion})` : ''}: ${money(price)}${ok ? '' : ' – đang hết'}`,
    askType: 'Bạn muốn đến lấy hay giao tận nơi?',
    noDelivery: 'Tuần này hết buổi giao hàng rồi. Bạn đến lấy được không?',
    deliveryWhen: (day, start, end, cutoffDay, cutoff) =>
      `Quán giao ${day}, từ ${timeVi(start)} đến ${timeVi(end)}. Nhận đơn giao đến ${timeVi(cutoff)} ${cutoffDay}.`,
    askAddress: 'Bạn gửi địa chỉ giao giúp mình: số nhà, tên đường và khu (suburb), ví dụ "12 High St, Wodonga".',
    noZone: (zones) => `Địa chỉ này chưa nằm trong khu quán giao (${zones}). Bạn gõ lại địa chỉ có tên khu, hoặc đổi sang đến lấy nhé.`,
    zoneFee: (name, fee) => `Khu ${name}, phí ship ${money(fee)}.`,
    askSlot: (day, step) => `Bạn muốn nhận hàng lúc mấy giờ ${day}? Mỗi khung ${step} phút quán chỉ giao một đơn, bên dưới là các giờ còn trống.`,
    slotTaken: (time, next) => `Khung ${timeVi(time)} có khách đặt rồi. Giờ trống gần nhất là ${timeVi(next)}, bạn chọn giờ bên dưới nhé.`,
    slotTakenLate: (next) => `Khung bạn chọn vừa có khách khác đặt trước. Giờ trống gần nhất là ${timeVi(next)}, bạn chọn lại giờ bên dưới nhé.`,
    slotsFull: 'Buổi giao này kín hết giờ rồi. Bạn đổi sang đến lấy được không?',
    slotOutside: (start, end) => `Quán giao từ ${timeVi(start)} đến ${timeVi(end)}. Bạn chọn giờ trong khoảng đó nhé.`,
    slotDayOnly: (day) => `Buổi giao gần nhất là ${day}. Bạn chọn giờ trong ngày đó nhé.`,
    badSlot: 'Bạn chọn giờ bên dưới hoặc gõ giờ, ví dụ "7h15" nhé.',
    noPickup: 'Hai tuần tới quán chưa có ngày lấy hàng. Bạn bấm "Gặp nhân viên" để hỏi quán nhé.',
    askTime: (day) => `Bạn lấy hàng lúc mấy giờ ${day}? Chọn giờ bên dưới hoặc gõ ngày giờ khác (vd "10h30" hoặc "Chủ nhật 9h").`,
    askTimeTyped: 'Bạn gõ ngày giờ muốn lấy giúp mình, ví dụ "Thứ 7 10h30" hoặc "20/12 9h".',
    badTime: 'Mình chưa đọc được giờ. Bạn gõ kiểu "10h30" hoặc "Thứ 7 9h" giúp mình nhé.',
    tooSoon: (lead) => `Quán cần ít nhất ${lead} phút để chuẩn bị, và nhận lấy hàng từ 6h đến 21h. Bạn chọn giờ khác nhé.`,
    tooFar: 'Quán chỉ nhận đặt trước tối đa 14 ngày. Bạn chọn ngày gần hơn nhé.',
    closedDay: 'Hôm đó quán nghỉ. Bạn chọn ngày khác nhé.',
    notSaturday: 'Quán thường cho lấy hàng vào thứ 7. Mình vẫn ghi giờ bạn chọn, quán sẽ nhắn xác nhận được hay không.',
    askName: 'Cho mình xin tên người nhận nhé.',
    askPhone: 'Cho mình xin số điện thoại để quán liên lạc khi cần.',
    badPhone: 'Số điện thoại cần ít nhất 8 chữ số. Bạn gõ lại giúp mình.',
    askNote: 'Bạn có ghi chú gì cho quán không? (vd: ít cay, lấy trễ 10 phút)',
    summary: (s) =>
      [
        'Bạn kiểm tra đơn giúp mình:',
        s.lines,
        s.fee ? `Phí ship: ${money(s.fee)}` : null,
        `Tổng: ${money(s.total)} (trả khi nhận hàng: tiền mặt hoặc chuyển khoản)`,
        s.delivery ? `Giao: ${s.when}\nĐịa chỉ: ${s.address}` : `Đến lấy: ${s.when}`,
        `Người nhận: ${s.name} – ${s.phone}`,
        s.note ? `Ghi chú: ${s.note}` : null,
        'Đúng rồi thì bấm "Xác nhận đặt".',
      ]
        .filter(Boolean)
        .join('\n'),
    placed: (n, total, where) =>
      `Quán đã nhận đơn #${n} ✅ Tổng ${money(total)}, trả khi nhận hàng.${where ? ` Chỗ lấy hàng: ${where}.` : ''} Quán sẽ liên lạc nếu cần hỏi thêm. Cảm ơn bạn!`,
    duplicate: (n) => `Đơn #${n} của bạn đã được ghi rồi, mình không tạo thêm đơn mới.`,
    errors: {
      closed: 'Quán đang tạm ngưng nhận đơn online. Bạn bấm "Gặp nhân viên" để đặt trực tiếp nhé.',
      closed_date: 'Hôm đó quán nghỉ. Bạn chọn ngày khác nhé.',
      cutoff: 'Đã quá giờ chốt đơn giao cho buổi này. Bạn đổi sang đến lấy, hoặc đặt cho buổi giao tuần sau nhé.',
      delivery_day: 'Giờ giao không đúng buổi giao của quán. Mình hỏi lại giờ giao nhé.',
      too_many: 'Số điện thoại này vừa đặt nhiều đơn trong 1 giờ. Bạn bấm "Gặp nhân viên" để quán hỗ trợ nhé.',
      busy: 'Quán đang nhận nhiều đơn cùng lúc. Bạn bấm "Xác nhận đặt" lại sau 1 phút nhé.',
      zone: 'Địa chỉ chưa nằm trong khu quán giao. Bạn gõ lại địa chỉ có tên khu, hoặc đổi sang đến lấy nhé.',
      other: 'Mình chưa gửi được đơn. Bạn bấm "Xác nhận đặt" lại, hoặc bấm "Gặp nhân viên" nhé.',
    },
    cancelled: 'Mình đã huỷ đơn đang soạn. Khi nào cần bạn cứ nhắn nhé.',
    info: (s) =>
      [
        s.delivery ? `Giao hàng: ${s.delivery}` : null,
        s.zones ? `Phí ship: ${s.zones}` : null,
        `Đến lấy: thường vào thứ 7, từ 6h đến 21h, đặt trước ít nhất ${s.lead} phút.`,
        s.address ? `Địa chỉ lấy hàng: ${s.address}` : null,
        'Trả tiền khi nhận: tiền mặt hoặc chuyển khoản.',
      ]
        .filter(Boolean)
        .join('\n'),
    handoff: 'Mình đã báo quán, nhân viên sẽ trả lời bạn ngay khi có thể (thường trong ngày).',
    bank: 'Dạ quán sẽ nhắn số tài khoản cho bạn để chuyển khoản nhé. Mình đã báo quán rồi ạ.',
    allergy: 'Câu hỏi về dị ứng và thành phần món cần quán trả lời chính xác, nên mình đã chuyển cho nhân viên. Bạn chờ quán nhắn lại nhé.',
    thanks: 'Không có gì ạ! Cần gì bạn cứ nhắn nhé.',
    fallback: 'Mình là trợ lý tự động nên chỉ giúp được thực đơn, đặt món và giờ lấy / giao. Bạn chọn bên dưới, hoặc bấm "Gặp nhân viên".',
    attachment: 'Mình chỉ đọc được tin nhắn chữ. Bạn gõ giúp mình, hoặc bấm "Gặp nhân viên" nhé.',
    stageHint: {
      address: 'Bạn gửi địa chỉ giao giúp mình nhé.',
      name: 'Cho mình xin tên người nhận nhé.',
      phone: 'Cho mình xin số điện thoại nhé.',
    },
  },
  en: {
    money,
    day: dayEn,
    time: timeEn,
    hello: (shop) =>
      `Hi, I'm the automated assistant for ${shop || 'our shop'} 👋 I can send the menu, take your order and tell you pickup and delivery times. ` +
      `To talk to a person, tap "Talk to staff".`,
    btnMenu: 'See menu',
    btnOrder: 'Order',
    btnInfo: 'Hours & delivery',
    btnHuman: 'Talk to staff',
    btnWeb: 'Order on website',
    btnDone: 'Done, checkout',
    btnClear: 'Clear cart',
    btnPickup: 'Pickup',
    btnDelivery: 'Delivery',
    btnOtherTime: 'Other time',
    btnNoNote: 'No note',
    btnConfirm: 'Confirm order',
    btnEdit: 'Edit items',
    btnCancel: 'Cancel',
    btnPickupInstead: 'Switch to pickup',
    menuTitle: "This week's menu:",
    soldOut: (names) => `Sold out: ${names.join(', ')}.`,
    menuEmpty: 'The menu is being updated. Please check back soon.',
    howToOrder: 'Type the dish and quantity, for example "2 banh cuon, 1 gio lua". Send more messages to add more.',
    added: (lines, total) => `Your cart:\n${lines}\nSubtotal: ${money(total)}\nType more to add, or tap "Done, checkout".`,
    line: (q, name, sum) => `• ${q} x ${name} – ${money(sum)}`,
    notUnderstood: (bits) => `I couldn't find: ${bits.join(', ')}. Please check the menu and type the dish name again.`,
    unavailable: (name) => `Sorry, ${name} is sold out. Please pick another dish.`,
    badQty: (name) => `${name} is sold in whole numbers (1, 2, 3...). Please type the quantity again.`,
    tooMuch: 'The limit is 50 per dish. For bigger orders, tap "Talk to staff".',
    cartEmpty: 'Your cart is empty. Type a dish and quantity to order.',
    cleared: 'I cleared your cart.',
    priceOf: (lines) => `Current prices:\n${lines}\nTo order, tap "Order" and type the quantity.`,
    priceLine: (name, price, portion, ok) => `• ${name}${portion ? ` (${portion})` : ''}: ${money(price)}${ok ? '' : ' – sold out'}`,
    askType: 'Pickup or delivery?',
    noDelivery: "This week's delivery is closed. Could you pick up instead?",
    deliveryWhen: (day, start, end, cutoffDay, cutoff) =>
      `We deliver on ${day}, ${timeEn(start)} to ${timeEn(end)}. Delivery orders close at ${timeEn(cutoff)} on ${cutoffDay}.`,
    askAddress: 'Please send the delivery address: number, street and suburb, e.g. "12 High St, Wodonga".',
    noZone: (zones) => `That address isn't in our delivery area (${zones}). Please type the address with the suburb, or switch to pickup.`,
    zoneFee: (name, fee) => `${name}, delivery fee ${money(fee)}.`,
    askSlot: (day, step) => `What time would you like it delivered on ${day}? We deliver one order per ${step}-minute slot; the free times are below.`,
    slotTaken: (time, next) => `${timeEn(time)} is already booked. The nearest free time is ${timeEn(next)}; please pick a time below.`,
    slotTakenLate: (next) => `Someone just booked that time. The nearest free time is ${timeEn(next)}; please pick again below.`,
    slotsFull: 'This delivery run is fully booked. Could you pick up instead?',
    slotOutside: (start, end) => `We deliver from ${timeEn(start)} to ${timeEn(end)}. Please pick a time in that range.`,
    slotDayOnly: (day) => `The next delivery run is ${day}. Please pick a time on that day.`,
    badSlot: 'Pick a time below or type one, e.g. "7:15am".',
    noPickup: 'There is no pickup day open in the next two weeks. Please tap "Talk to staff".',
    askTime: (day) => `What time would you like to pick up on ${day}? Pick one below or type another day and time (e.g. "10:30am" or "Sunday 9am").`,
    askTimeTyped: 'Please type the day and time, e.g. "Saturday 10:30am" or "20/12 9am".',
    badTime: 'I couldn\'t read the time. Please type something like "10:30am" or "Saturday 9am".',
    tooSoon: (lead) => `We need at least ${lead} minutes to prepare, and pickup is between 6am and 9pm. Please choose another time.`,
    tooFar: 'We take orders up to 14 days ahead. Please choose an earlier day.',
    closedDay: "We're closed that day. Please choose another day.",
    notSaturday: "Pickup is usually on Saturday. I'll note the time you chose and the shop will message you to confirm.",
    askName: "What's the name for the order?",
    askPhone: "What's your phone number, in case the shop needs to reach you?",
    badPhone: 'The phone number needs at least 8 digits. Please type it again.',
    askNote: 'Any note for the shop? (e.g. less spicy, picking up 10 minutes late)',
    summary: (s) =>
      [
        'Please check your order:',
        s.lines,
        s.fee ? `Delivery fee: ${money(s.fee)}` : null,
        `Total: ${money(s.total)} (pay when you receive it: cash or bank transfer)`,
        s.delivery ? `Delivery: ${s.when}\nAddress: ${s.address}` : `Pickup: ${s.when}`,
        `Name: ${s.name} – ${s.phone}`,
        s.note ? `Note: ${s.note}` : null,
        'If it all looks right, tap "Confirm order".',
      ]
        .filter(Boolean)
        .join('\n'),
    placed: (n, total, where) =>
      `Order #${n} received ✅ Total ${money(total)}, pay when you receive it.${where ? ` Pickup address: ${where}.` : ''} The shop will contact you if anything needs checking. Thank you!`,
    duplicate: (n) => `Your order #${n} is already in, so I didn't create another one.`,
    errors: {
      closed: 'Online ordering is paused right now. Tap "Talk to staff" to order directly.',
      closed_date: "We're closed that day. Please choose another day.",
      cutoff: "This delivery run has closed. Switch to pickup, or order for next week's delivery.",
      delivery_day: "That time isn't in our delivery run. Let's pick the delivery time again.",
      too_many: 'This phone number has placed several orders in the last hour. Tap "Talk to staff" for help.',
      busy: 'We are getting a lot of orders right now. Please tap "Confirm order" again in a minute.',
      zone: "That address isn't in our delivery area. Please type the address with the suburb, or switch to pickup.",
      other: "I couldn't send the order. Tap \"Confirm order\" again, or tap \"Talk to staff\".",
    },
    cancelled: "I cancelled the order in progress. Message any time when you're ready.",
    info: (s) =>
      [
        s.delivery ? `Delivery: ${s.delivery}` : null,
        s.zones ? `Delivery fees: ${s.zones}` : null,
        `Pickup: usually Saturday, 6am to 9pm, order at least ${s.lead} minutes ahead.`,
        s.address ? `Pickup address: ${s.address}` : null,
        'Pay when you receive it: cash or bank transfer.',
      ]
        .filter(Boolean)
        .join('\n'),
    handoff: "I've let the shop know. Someone will reply as soon as they can (usually the same day).",
    bank: "The shop will message you the account details for the transfer. I've let them know.",
    allergy: "Questions about allergies and ingredients need an exact answer from the shop, so I've passed this to the staff. They'll message you back.",
    thanks: "You're welcome! Message any time.",
    fallback: "I'm an automated assistant, so I can help with the menu, orders and pickup or delivery times. Choose below, or tap \"Talk to staff\".",
    attachment: 'I can only read text messages. Please type it, or tap "Talk to staff".',
    stageHint: {
      address: 'Please send the delivery address.',
      name: "What's the name for the order?",
      phone: "What's your phone number?",
    },
  },
};
